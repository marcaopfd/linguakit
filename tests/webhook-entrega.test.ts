import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { camposDoAviso, chaveDaEntrega, idDoProduto, produtosAceitos } from '@/lib/kiwify'
import { semComentarios } from './sem-comentarios'

const ler = (f: string) => readFileSync(join(process.cwd(), f), 'utf-8')
const rota = ler('app/api/webhook/kiwify/route.ts')
const codigo = semComentarios(rota)

afterEach(() => { delete process.env.KIWIFY_PRODUCT_IDS })

describe('a mesma entrega não conta duas vezes', () => {
  /**
   * A doc da Kiwify diz, com estas palavras, que o mesmo evento PODE chegar
   * mais de uma vez: entrega falha é reenviada "algumas vezes" com intervalos
   * de 1 a 10 minutos, há reenvio manual no painel, e a assinatura não carrega
   * carimbo de tempo nem id de entrega — então ela não protege contra
   * repetição. A recomendação da própria doc é deduplicar por
   * `order_id + webhook_event_type`.
   */
  it('a chave é o pedido mais o evento', () => {
    expect(chaveDaEntrega({ order_id: 'ped-1' }, 'order_approved')).toBe('ped-1:order_approved')
  })

  it('o mesmo pedido com eventos diferentes são entregas diferentes', () => {
    // Senão o reembolso de um pedido seria descartado como repetição da
    // aprovação dele.
    expect(chaveDaEntrega({ order_id: 'ped-1' }, 'order_refunded'))
      .not.toBe(chaveDaEntrega({ order_id: 'ped-1' }, 'order_approved'))
  })

  it('renovação é entrega nova, porque cada cobrança tem o seu pedido', () => {
    const primeira = chaveDaEntrega({ order_id: 'ped-1', subscription_id: 'ass-9' }, 'subscription_renewed')
    const segunda = chaveDaEntrega({ order_id: 'ped-2', subscription_id: 'ass-9' }, 'subscription_renewed')
    expect(primeira).not.toBe(segunda)
  })

  it('sem pedido vale a assinatura, como a doc recomenda', () => {
    // Nos eventos de período de teste `order_id` vem nulo.
    expect(chaveDaEntrega({ subscription_id: 'ass-9' }, 'subscription_trial_started'))
      .toBe('ass-9:subscription_trial_started')
  })

  it('sem nenhum dos dois, não há chave — e o aviso entra mesmo assim', () => {
    // Nulo no banco: o Postgres considera nulos distintos, então o caso
    // estranho continua sendo gravado. Barrá-lo perderia dinheiro registrado.
    expect(chaveDaEntrega({}, 'order_approved')).toBeNull()
  })

  it('quem recusa a segunda gravação é o BANCO, não um if', () => {
    // Duas entregas simultâneas passariam as duas por um `findFirst` antes de
    // qualquer uma gravar.
    expect(ler('prisma/schema.prisma')).toMatch(/deliveryKey String\?\s+@unique/)
    const sql = ler('prisma/migrations/20261203120000_entrega_do_aviso/migration.sql')
    expect(sql).toContain('CREATE UNIQUE INDEX "PaymentNotice_deliveryKey_key"')
  })

  it('entrega repetida já aplicada não é aplicada de novo', () => {
    // O caso perigoso: um `order_approved` reentregue DEPOIS de um reembolso
    // devolveria o acesso a quem já recebeu o dinheiro de volta.
    expect(codigo).toContain("err.code === 'P2002'")
    expect(codigo).toContain('anterior.appliedAt')
  })

  it('entrega repetida ainda PENDENTE é aplicada', () => {
    /**
     * Isto é o que faz o 500 da revogação funcionar, e eu só vi escrevendo os
     * dois: se o reenvio pedido pelo 500 fosse engolido aqui como "duplicado",
     * o reembolso nunca seria aplicado — e o estado final seria PIOR do que
     * antes, porque agora existiria uma linha dizendo que o aviso chegou.
     */
    const bloco = codigo.slice(codigo.indexOf("err.code === 'P2002'"))
    expect(bloco).toContain('guardado = anterior')
    expect(bloco.indexOf('guardado = anterior')).toBeLessThan(bloco.indexOf('prisma.student.update'))
  })
})

describe('a falha ao aplicar responde pelo lado para onde o aviso ia', () => {
  it('conceder que falha devolve 2xx', () => {
    // O dinheiro está registrado e a pessoa recupera o acesso sozinha em "já
    // paguei e não liberou" — ela está esperando por isso.
    expect(codigo).toContain('pendente: true')
  })

  it('revogar que falha devolve 500, para a Kiwify reenviar', () => {
    /**
     * Antes era 200 nos dois casos, e aí estava o buraco: ninguém volta ao
     * site para pedir que o próprio acesso seja cortado. O aviso de reembolso
     * ficava pendente para sempre, o reembolsado estudava de graça, e a nossa
     * resposta dizia que estava tudo certo.
     */
    expect(codigo).toContain("if (regra.estado !== 'active')")
    const bloco = codigo.slice(codigo.indexOf("if (regra.estado !== 'active')"))
    expect(bloco.slice(0, 200)).toContain('status: 500')
  })
})

describe('a renovação acha quem trocou de e-mail', () => {
  it('procura pelo billingRef quando o e-mail não acha ninguém', () => {
    /**
     * `billingRef` era gravado na primeira cobrança, é único, e nunca era
     * LIDO. Quem trocasse o e-mail da conta depois de assinar deixava de ser
     * encontrado na renovação: continuaria pagando e veria o acesso vencer,
     * porque o aviso cairia como "sem dono".
     */
    expect(codigo).toContain('where: { billingRef: aviso.subscription_id }')
    expect(codigo.indexOf('where: { email }'))
      .toBeLessThan(codigo.indexOf('where: { billingRef: aviso.subscription_id }'))
  })
})

describe('de qual produto veio a compra', () => {
  /**
   * O webhook nunca perguntou. Hoje é inofensivo porque só existe um produto
   * na conta; no dia em que ele vender outra coisa pela Kiwify, quem comprar
   * aquilo ganha o curso junto.
   *
   * E a documentação da Kiwify NÃO documenta campo de produto nenhum — os
   * exemplos dizem que omitem o objeto `Product` e nenhuma página mostra as
   * chaves dele. Então a regra é construída para nunca barrar dinheiro por
   * causa de um palpite.
   */
  it('sem a variável, não há lista — e tudo passa', () => {
    expect(produtosAceitos()).toEqual([])
  })

  it('a lista aceita espaço solto, que é como se cola de um painel', () => {
    process.env.KIWIFY_PRODUCT_IDS = ' abc , def ,,'
    expect(produtosAceitos()).toEqual(['abc', 'def'])
  })

  it('acha o id nas grafias plausíveis', () => {
    expect(idDoProduto({ product_id: 'p1' })).toBe('p1')
    expect(idDoProduto({ Product: { product_id: 'p2' } })).toBe('p2')
    expect(idDoProduto({ Product: { id: 'p3' } })).toBe('p3')
    expect(idDoProduto({ product: { id: 'p4' } })).toBe('p4')
  })

  it('NÃO confunde o id do plano com o id do produto', () => {
    /**
     * Quase entrou como último recurso, e seria o estrago que esta função
     * existe para não causar: se a variável guardasse ids de produto e a
     * comparação caísse no id do plano, nenhuma venda de assinatura casaria,
     * todas seriam ignoradas, e ninguém receberia acesso depois de pagar.
     */
    expect(idDoProduto({ Subscription: { plan: { frequency: 'monthly' } } })).toBeNull()
    expect(ler('lib/kiwify.ts')).not.toContain('Subscription?.plan?.id')
  })

  it('sem campo de produto, devolve nulo em vez de inventar', () => {
    expect(idDoProduto({ order_id: 'ped-1' })).toBeNull()
  })

  it('o id vai para o banco como vier, inclusive nulo', () => {
    // É a medição que diz o nome do campo: na primeira venda de verdade, ou a
    // coluna vem preenchida — e aí está provado — ou vem nula, e a resposta
    // também é essa.
    expect(codigo).toContain('productId: produto')
    expect(ler('prisma/schema.prisma')).toContain('productId  String?')
  })

  it('produto fora da lista é ignorado com 200, e não com erro', () => {
    // É venda de outro produto dele, não é erro nosso, e 500 faria a Kiwify
    // reenviar para sempre uma coisa que nunca vamos querer.
    expect(codigo).toContain("ignorado: 'outro produto'")
    const bloco = codigo.slice(codigo.indexOf("ignorado: 'outro produto'") - 400)
    expect(bloco.slice(0, 400)).toContain('aceitos.length && produto')
  })

  it('o portão do produto vem depois da assinatura HMAC', () => {
    // A ordem importa: conferir produto em corpo não assinado seria confiar
    // num JSON que qualquer um escreve.
    expect(codigo.indexOf('assinaturaConfere(')).toBeLessThan(codigo.indexOf('produtosAceitos()'))
  })
})

describe('a anotação que responde a pergunta do produto', () => {
  /**
   * A doc da Kiwify não diz como o produto vem, e o painel de testes dela não
   * mostrou a entrega. Então quem responde é o próprio aviso, quando chegar um
   * de verdade.
   */
  it('diz os nomes dos campos, inclusive os de dentro', () => {
    expect(camposDoAviso({ order_id: 'p1', Customer: { email: 'a@b.c', cpf: '000' } }))
      .toBe('order_id Customer:{email,cpf}')
  })

  it('NUNCA põe valor nenhum no log', () => {
    /**
     * Esta é a razão da função existir em vez de um JSON.stringify: um aviso
     * de verdade carrega nome, e-mail, telefone e CPF de quem comprou, e log
     * de servidor não é lugar para nada disso.
     */
    const anotado = camposDoAviso({
      order_id: 'pedido-secreto',
      Customer: { email: 'ana@exemplo.com', cpf: '12345678900', full_name: 'Ana' },
    })
    for (const valor of ['pedido-secreto', 'ana@exemplo.com', '12345678900', 'Ana']) {
      expect(anotado, valor).not.toContain(valor)
    }
  })

  it('aguenta corpo estranho sem quebrar o webhook', () => {
    expect(camposDoAviso(null)).toBe('(sem corpo)')
    expect(camposDoAviso('texto')).toBe('(sem corpo)')
    expect(camposDoAviso({ lista: [1, 2] })).toBe('lista')
  })

  it('só anota quando o produto NÃO foi achado', () => {
    // Achado, a pergunta já está respondida; anotar sempre seria ruído em
    // toda venda.
    expect(codigo).toContain('if (!produto) console.log')
  })
})

describe('o reenvio que acha o aluno também dá dono ao aviso', () => {
  /*
   * Na PRIMEIRA entrega a conta pode não existir: a linha é gravada com
   * `studentId` nulo. O reenvio acha o aluno e aplica — mas só escrevia
   * `appliedAt`, e `pagamentosSemDono` filtra por `studentId: null`. O aviso
   * APLICADO ficava para sempre na lista de "pagamentos sem dono" do painel,
   * que é a lista que se olha para achar à mão quem pagou e não recebeu.
   */
  it('escreve o studentId na linha que já existia', () => {
    const repetida = codigo.slice(codigo.indexOf("err.code === 'P2002'"))
    const ate = repetida.slice(0, repetida.indexOf('guardado = anterior') + 400)
    expect(ate).toContain('studentId: dono.id')
  })
})

describe('o e-mail de "seu acesso está pronto"', () => {
  /*
   * `(dono.plan ?? 'free') === 'free'` lia a coluna errada: `plan` diz qual
   * plano a pessoa JÁ TEVE, não se ela tem acesso agora. Quem assinou seis
   * meses, deixou vencer e voltou a pagar continua com `plan: 'monthly'` — e
   * era exatamente essa pessoa, a que voltou, que não recebia o e-mail com o
   * link do curso.
   */
  it('vai para quem não tinha acesso valendo, e não para quem nunca pagou nada', () => {
    expect(codigo).toContain('!assinaturaValendo(dono)')
    expect(codigo).not.toContain("(dono.plan ?? 'free') === 'free'")
  })

  it('e para isso o aluno é lido com estado e validade, não só com o plano', () => {
    const campos = codigo.slice(codigo.indexOf('const campos'), codigo.indexOf('const campos') + 160)
    for (const c of ['planStatus: true', 'renewsAt: true']) expect(campos, c).toContain(c)
  })
})

describe('o login também aplica o pagamento que ficou pendente', () => {
  /*
   * O webhook responde 200 e deixa o aviso pendente quando GRAVA o dinheiro
   * mas falha ao escrever no aluno. Desse ponto em diante o acesso só abria
   * se a pessoa achasse o botão "já paguei e não liberou" dentro da Conta;
   * quem não o acha conclui que o site não entrega o que vendeu.
   */
  const login = semComentarios(ler('app/api/student/login/route.ts'))

  it('aplica, e só para quem não tem acesso valendo', () => {
    expect(login).toContain('aplicarPagamentoPendente(')
    expect(login).toContain('!assinaturaValendo(student)')
  })

  it('e um erro ao aplicar não impede ninguém de entrar na própria conta', () => {
    const trecho = login.slice(login.indexOf('!assinaturaValendo(student)'))
    const ate = trecho.slice(0, trecho.indexOf('NextResponse.json({ ok: true'))
    expect(ate).toContain('try {')
    expect(ate).toContain('catch')
  })
})
