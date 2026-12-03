/**
 * O link do checkout, com o comprador dentro.
 *
 * A Kiwify aceita `email` e `name` na URL e já preenche os campos do
 * checkout. Isso não é conveniência: o aviso de compra volta identificado
 * pelo e-mail do comprador, e é por ele que o webhook acha o aluno na PRIMEIRA
 * cobrança. E-mail digitado diferente é dinheiro que entra sem liberar nada.
 *
 * Nas renovações existe um segundo caminho — o `billingRef`, gravado na
 * primeira cobrança —, mas ele só existe depois de a primeira ter encontrado
 * alguém. Então este link continua sendo o que importa.
 *
 * A pessoa ainda pode trocar o campo na tela da Kiwify. Para esse dia existe
 * o "já paguei e não liberou", na Conta, e a lista de pagamentos sem dono no
 * painel do professor.
 */
export function linkDoCheckout(base: string, email: string, nome?: string | null): string {
  try {
    const url = new URL(base)
    url.searchParams.set('email', email)
    const limpo = nome?.trim()
    if (limpo) url.searchParams.set('name', limpo)
    return url.toString()
  } catch {
    // Link mal colado na variável de ambiente: melhor mandar como está do que
    // sumir com o botão de pagar.
    return base
  }
}

export type AvisoDaKiwify = {
  order_id?: string
  order_status?: string
  webhook_event_type?: string
  subscription_id?: string
  // A documentação omite o objeto do comprador dos exemplos de webhook, e na
  // API de vendas ele é `customer`, minúsculo. Aceitar as duas grafias custa
  // uma linha; errar a grafia devolve "compra sem e-mail" para quem pagou.
  Customer?: { email?: string }
  customer?: { email?: string }
  Subscription?: { plan?: { frequency?: string }; next_payment?: string }
  // Nenhum destes está documentado — ver `produtosAceitos`.
  product_id?: string
  Product?: { id?: string; product_id?: string }
  product?: { id?: string; product_id?: string }
}

/**
 * Os produtos que liberam o curso, se a variável estiver configurada.
 *
 * O PROBLEMA QUE ISTO ATACA: o webhook nunca perguntou de qual produto veio a
 * compra. Hoje é inofensivo porque só existe um produto na conta — no dia em
 * que o Marcos vender qualquer outra coisa pela Kiwify, quem comprar aquilo
 * ganha o curso de inglês junto, e ninguém percebe, porque do lado de cá
 * parece uma venda normal.
 *
 * E AQUI ESTÁ O LIMITE HONESTO: a documentação da Kiwify NÃO documenta campo
 * de produto nenhum. Os exemplos de payload dizem, com estas palavras, que
 * omitem o objeto `Product`, e nenhuma das páginas de webhook mostra as
 * chaves dele. Escrever a conferência por chute teria dois destinos, os dois
 * ruins: não fazer nada, ou barrar venda de verdade.
 *
 * Então a regra é construída para NUNCA barrar dinheiro por causa de um
 * palpite meu:
 *
 *   - variável não configurada  → passa (é o estado de hoje, risco zero);
 *   - id achado e na lista      → passa;
 *   - id achado e fora da lista → ignora, com 200: é venda de OUTRO produto
 *     dele, não é erro, e 500 faria a Kiwify reenviar para sempre;
 *   - id NÃO achado             → passa, e grava `productId: null` no aviso.
 *
 * O último é o ponto: a única ameaça real aqui é um produto dele mesmo, não um
 * atacante — a assinatura HMAC já provou que o aviso é da Kiwify. Perder uma
 * venda para defender contra isso seria trocar um prejuízo certo por um risco
 * futuro. E a coluna `productId` resolve a incógnita sozinha: na primeira
 * venda de verdade ela vem preenchida, e aí o nome do campo está provado, ou
 * vem nula, e a resposta também é essa.
 */
export function produtosAceitos(): string[] {
  return (process.env.KIWIFY_PRODUCT_IDS ?? '')
    .split(',')
    .map(p => p.trim())
    .filter(Boolean)
}

/**
 * O id do produto, procurado nos caminhos plausíveis.
 *
 * Nenhum destes está na documentação — ver `produtosAceitos`. São as formas
 * que a Kiwify usa nos campos que ELA documenta: snake_case na raiz, e objeto
 * com inicial maiúscula quando é aninhado (`Customer`, `Subscription`).
 *
 * `Subscription.plan.id` NÃO entra, e quase entrou. Ele é o id do PLANO, que é
 * outro identificador: se a variável guardasse ids de produto e a comparação
 * caísse no id do plano, nenhuma venda de assinatura casaria, todas seriam
 * ignoradas, e ninguém receberia acesso depois de pagar. Exatamente o estrago
 * que esta função foi escrita para não causar.
 */
export function idDoProduto(aviso: AvisoDaKiwify): string | null {
  return aviso.product_id
    ?? aviso.Product?.product_id
    ?? aviso.Product?.id
    ?? aviso.product?.product_id
    ?? aviso.product?.id
    ?? null
}

/**
 * A chave desta entrega.
 *
 * `order_id` por cobrança — a doc diz que cada cobrança de uma assinatura, a
 * primeira e cada renovação, tem o seu. Nos eventos de período de teste
 * `order_id` vem nulo, e aí vale `subscription_id`, que é o que a própria doc
 * recomenda.
 */
export function chaveDaEntrega(aviso: AvisoDaKiwify, evento: string): string | null {
  const id = aviso.order_id ?? aviso.subscription_id
  return id ? `${id}:${evento}` : null
}

/**
 * Os NOMES dos campos que o aviso trouxe. Sem valor nenhum.
 *
 * Existe por um impasse real: a documentação da Kiwify não diz como o produto
 * vem no aviso, e o painel dela não mostrou a entrega de teste. Então quem
 * responde é o próprio aviso, quando chegar um de verdade.
 *
 * SÓ NOMES, nunca valores, e isto é o ponto da função: um aviso de verdade
 * carrega nome, e-mail, telefone e CPF de quem comprou, e log de servidor não
 * é lugar para nada disso. `Customer: [email, full_name]` me diz o formato do
 * payload sem dizer quem é a pessoa.
 *
 * Um nível de aninhamento basta: é onde a Kiwify põe tudo que importa
 * (`Customer`, `Subscription`, `Product`).
 */
export function camposDoAviso(aviso: unknown): string {
  if (!aviso || typeof aviso !== 'object') return '(sem corpo)'
  const partes: string[] = []
  for (const [chave, valor] of Object.entries(aviso as Record<string, unknown>)) {
    if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
      partes.push(`${chave}:{${Object.keys(valor as object).join(',')}}`)
    } else {
      partes.push(chave)
    }
  }
  return partes.join(' ')
}
