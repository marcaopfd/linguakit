import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { linkDoCheckout } from '@/lib/kiwify'
import { avisoQueVale, avisosQuePodemEntrar, liberouAcesso, planoDoAviso, SEM_DONO, type AvisoGuardado } from '@/lib/pagamento'
import { semComentarios } from './sem-comentarios'

const raiz = join(__dirname, '..')
const ler = (p: string) => readFileSync(join(raiz, p), 'utf8')

function aviso(parcial: Partial<AvisoGuardado> & { createdAt: Date }): AvisoGuardado {
  return {
    plan: 'annual',
    status: 'active',
    renewsAt: null,
    billingRef: null,
    ...parcial,
  }
}

describe('qual aviso de pagamento vale', () => {
  it('não acha nada quando não há aviso guardado', () => {
    expect(avisoQueVale([])).toBeNull()
  })

  it('escolhe o mais recente, não o primeiro da lista', () => {
    // O bug que isto guarda: pegar avisos[0] confiando na ordenação do banco.
    // Se a consulta mudar de ordem um dia, quem cancelou volta a ter acesso.
    const janeiro = aviso({ createdAt: new Date('2026-01-10'), status: 'active' })
    const marco = aviso({ createdAt: new Date('2026-03-10'), status: 'canceled' })
    expect(avisoQueVale([janeiro, marco])?.status).toBe('canceled')
    expect(avisoQueVale([marco, janeiro])?.status).toBe('canceled')
  })

  it('traduz o aviso ativo para as colunas do aluno', () => {
    const vale = new Date('2027-01-01')
    const dados = planoDoAviso(aviso({
      createdAt: new Date('2026-01-01'),
      plan: 'monthly',
      status: 'active',
      renewsAt: vale,
      billingRef: 'sub_123',
    }))
    expect(dados).toEqual({
      plan: 'monthly',
      planStatus: 'active',
      renewsAt: vale,
      billingRef: 'sub_123',
    })
  })

  it('não deixa um aviso cancelado carregar data de validade', () => {
    // A Kiwify manda, no aviso de cancelamento, a data em que a assinatura ia
    // renovar. Aplicar essa data devolveria acesso a quem cancelou, porque em
    // lib/plano.ts data futura vale mais que estado cancelado — e um reembolso
    // seguido do cancelamento automático da assinatura cairia exatamente aqui.
    for (const status of ['canceled', 'paused']) {
      const dados = planoDoAviso(aviso({
        createdAt: new Date('2026-01-01'),
        plan: 'monthly',
        status,
        renewsAt: new Date('2027-01-01'),
      }))
      expect(dados.renewsAt, status).toBeNull()
    }
  })

  it('não apaga a referência da assinatura quando o aviso não traz uma', () => {
    // billingRef é como a renovação acha o aluno quando o e-mail muda. Gravar
    // null por cima de uma referência existente a perderia para sempre.
    const dados = planoDoAviso(aviso({ createdAt: new Date('2026-01-01'), billingRef: null }))
    expect('billingRef' in dados).toBe(false)
  })
})

describe('o encontro entre o pagamento e a conta', () => {
  const webhook = ler('app/api/webhook/kiwify/route.ts')
  const cadastro = ler('app/api/student/signup/route.ts')
  const reivindicar = ler('app/api/student/claim/route.ts')
  const exclusao = ler('app/api/students/[id]/route.ts')

  it('grava o aviso ANTES de tentar aplicá-lo', () => {
    // Esta ordem é o que impede um pedido pago de desaparecer. Com a escrita
    // no aluno primeiro, qualquer erro ali — colisão de chave única em
    // billingRef, banco dormindo — devolvia 500 sem ter gravado nada, e o
    // dinheiro sumia enquanto a Kiwify batia no mesmo erro por dez minutos.
    expect(webhook).toContain('prisma.paymentNotice.create')
    const posCreate = webhook.indexOf('prisma.paymentNotice.create')
    const posUpdate = webhook.indexOf('prisma.student.update')
    expect(posCreate).toBeGreaterThan(0)
    expect(posUpdate).toBeGreaterThan(0)
    expect(posCreate).toBeLessThan(posUpdate)
  })

  it('nasce pendente, para o conserto depois conseguir achá-lo', () => {
    // lib/pagamento.ts procura avisos com appliedAt nulo. Gravar já aplicado
    // antes de aplicar de fato esconderia o aviso de quem iria consertá-lo.
    // Pela chave de fechamento do `data:`, e não por uma janela de N
    // caracteres: a janela de 500 quebrou quando o `create` ganhou orderId,
    // deliveryKey e productId, sem nada de errado no código.
    const bloco = webhook.slice(webhook.indexOf('prisma.paymentNotice.create'))
    expect(bloco.slice(0, bloco.indexOf('},\n      }))'))).toContain('appliedAt: null')
  })

  it('devolve 2xx quando CONCEDER falha, porque o aviso já está guardado', () => {
    // 500 aqui faria a Kiwify reenviar e bater no mesmo erro. O dinheiro está
    // registrado, e a pessoa recupera o acesso sozinha em "já paguei e não
    // liberou" — ela está esperando por isso.
    expect(webhook).toContain('pendente: true')
  })

  it('devolve 500 quando REVOGAR falha, porque ninguém vem consertar', () => {
    /**
     * A assimetria é o ponto, e antes ela não existia: era 200 nos dois casos.
     * O raciocínio do 200 — "fica pendente e alguém aplica depois" — vale para
     * quem GANHA acesso, que está esperando e aperta o botão. Para quem PERDE
     * não vale nada: ninguém volta ao site para pedir que o próprio acesso
     * seja cortado. O aviso ficava pendente para sempre e o reembolsado
     * estudava de graça, com um 200 nosso dizendo que estava tudo certo.
     */
    expect(webhook).toContain("if (regra.estado !== 'active')")
    expect(webhook).toContain("{ error: 'Não foi possível revogar' }, { status: 500 }")
  })

  it('procura o pagamento à espera quando a conta nasce', () => {
    for (const [nome, fonte] of [['cadastro', cadastro], ['claim', reivindicar]] as const) {
      expect(fonte, nome).toContain('aplicarPagamentoPendente')
    }
  })

  it('leva o aviso junto quando o aluno é apagado', () => {
    // Ele guarda o e-mail da pessoa, então é dado dela, mesmo sem chave
    // estrangeira que obrigue.
    const handler = exclusao.slice(exclusao.indexOf('export async function DELETE'))
    // Dentro da transação, por isso `tx.` e não `prisma.`: ou a pessoa inteira
    // sai, ou nada sai.
    expect(handler).toContain('tx.paymentNotice.deleteMany')
  })
})

describe('o checkout leva o comprador junto', () => {
  const planos = ler('app/learn/[studentId]/assinar/view.tsx')

  it('põe e-mail e nome na URL da Kiwify', () => {
    // Sem isso a pessoa digita outro e-mail no checkout e a compra não acha
    // a conta — o dinheiro entra e o acesso não.
    const url = new URL(linkDoCheckout('https://pay.kiwify.com.br/abc123', 'ana@exemplo.com', ' Ana Maria '))
    expect(url.searchParams.get('email')).toBe('ana@exemplo.com')
    expect(url.searchParams.get('name')).toBe('Ana Maria')
    expect(url.origin + url.pathname).toBe('https://pay.kiwify.com.br/abc123')
  })

  it('preserva os parâmetros que o link já trazia', () => {
    // O link da Kiwify pode vir com rastreamento colado. Trocar a URL inteira
    // apagaria isso sem ninguém notar.
    const url = new URL(linkDoCheckout('https://pay.kiwify.com.br/abc?src=instagram', 'ana@exemplo.com'))
    expect(url.searchParams.get('src')).toBe('instagram')
    expect(url.searchParams.get('email')).toBe('ana@exemplo.com')
    expect(url.searchParams.has('name')).toBe(false)
  })

  it('devolve o link como está quando ele não é uma URL válida', () => {
    // Variável de ambiente mal colada não pode sumir com o botão de pagar.
    expect(linkDoCheckout('isso-nao-e-url', 'ana@exemplo.com')).toBe('isso-nao-e-url')
  })

  it('não mostra botão de pagar para quem ainda não tem conta', () => {
    expect(planos).toContain('{!email ?')
    expect(planos).toContain('/conta')
  })
})

describe('a volta da Kiwify', () => {
  const pagina = ler('app/obrigado/page.tsx')
  const proxy = ler('proxy.ts')

  it('deixa a página de obrigado aberta a quem não tem sessão de professor', () => {
    // É para onde a Kiwify manda o comprador. Atrás de qualquer login, o
    // dinheiro entraria e a pessoa bateria numa porta fechada.
    const publicas = proxy.slice(proxy.indexOf('const PUBLIC_PATHS'), proxy.indexOf('function isUnder'))
    expect(publicas).toContain("'/obrigado'")
  })

  it('descobre quem voltou pelo cookie, já que a Kiwify não manda parâmetro', () => {
    expect(pagina).toContain('sessaoDoToken')
    expect(pagina).toContain('STUDENT_COOKIE')
  })

  it('tenta casar o pagamento guardado antes de dizer que está esperando', () => {
    const pos = pagina.indexOf('aplicarPagamentoPendente')
    const esperando = pagina.indexOf("estado=\"esperando\"")
    expect(pos).toBeGreaterThan(0)
    expect(esperando).toBeGreaterThan(pos)
  })
})

describe('achar um aviso não é o mesmo que liberar o acesso', () => {
  /*
   * As duas telas que aplicam um pagamento guardado perguntavam `if (pago)`,
   * e `pago` é apenas "havia um aviso esperando". Quem pagou com outro
   * e-mail, nunca criou a conta e depois pediu o dinheiro de volta deixa dois
   * avisos guardados; vale o mais recente, que é o reembolso. /obrigado dizia
   * "Pronto. Está tudo seu." e punha o botão de começar, que abria um curso
   * trancado — e a rota de "já paguei e não liberou" dizia "Plano liberado".
   */
  const aplicado = (a: AvisoGuardado) => planoDoAviso(a)
  const criado = new Date('2026-05-01')

  it('libera quando o aviso que vale é de pagamento', () => {
    expect(liberouAcesso(aplicado(aviso({
      createdAt: criado, plan: 'annual', status: 'active',
      renewsAt: new Date('2027-05-01'),
    })))).toBe(true)
  })

  it('não libera quando o aviso que vale é cancelamento', () => {
    // `planoDoAviso` já tira a data de quem não está ativo, de propósito —
    // e sem data um plano cancelado não vale (lib/plano.ts).
    expect(liberouAcesso(aplicado(aviso({
      createdAt: criado, plan: 'annual', status: 'canceled',
      renewsAt: new Date('2027-05-01'),
    })))).toBe(false)
  })

  it('não libera quando o aviso que vale é reembolso', () => {
    expect(liberouAcesso(aplicado(aviso({
      createdAt: criado, plan: 'free', status: 'canceled', renewsAt: null,
    })))).toBe(false)
  })

  it('não libera quando não havia aviso nenhum', () => {
    expect(liberouAcesso(null)).toBe(false)
  })

  it('e as duas telas DECIDEM por ela, não só a importam', () => {
    // Importar e não usar é o jeito de este teste passar provando nada.
    const pagina = semComentarios(ler('app/obrigado/page.tsx'))
    expect(pagina).toContain('liberouAcesso(pago)')
    expect(pagina).not.toMatch(/if \(pago\)/)

    const rota = semComentarios(ler('app/api/student/pagamento/route.ts'))
    expect(rota).toContain('liberouAcesso(aplicado)')
    expect(rota).not.toMatch(/Boolean\(aplicado\)/)
  })
})

describe('"já paguei e não liberou", a rota', () => {
  // Sem comentários: eles falam de 404 e de ordem, e o teste mede o CÓDIGO.
  const rota = semComentarios(ler('app/api/student/pagamento/route.ts'))

  it('passa pelo portão antes de dizer se o id existe', () => {
    /*
     * `negarSeNaoForOAluno` responde 403 a id inexistente de propósito, para
     * a rota não virar um jeito de separar os ids que existem dos que não.
     * Esta rota desfazia isso: buscava o aluno primeiro e devolvia 404.
     */
    // A CHAMADA, e não o `import` — que fica no alto do arquivo e passaria
    // por este teste mesmo se o portão fosse apagado do corpo da rota.
    const portao = rota.indexOf('negarSeNaoForOAluno(req')
    const busca = rota.indexOf('prisma.student.findUnique')
    expect(portao).toBeGreaterThan(0)
    expect(busca).toBeGreaterThan(0)
    expect(portao).toBeLessThan(busca)
    expect(rota).not.toContain('404')
  })

  it('diz que achou quando o plano JÁ está valendo, sem aviso pendente nenhum', () => {
    /*
     * A corrida comum: /obrigado abre, renderiza "esperando", e o aviso da
     * Kiwify chega um segundo depois e é aplicado direto no aluno. Daí em
     * diante não existe aviso pendente para esta rota achar — ela devolvia
     * `encontrado: false` nas seis batidas e terminava dizendo a quem acabou
     * de pagar que o pagamento não foi encontrado.
     */
    const jaVale = rota.indexOf('assinaturaValendo(student)')
    const aplica = rota.indexOf('aplicarPagamentoPendente(')
    expect(jaVale).toBeGreaterThan(0)
    expect(jaVale).toBeLessThan(aplica)
  })
})

describe('o aviso sem dono é de quem tem a prova', () => {
  /**
   * O FURO, medido no produto rodando, em três lugares.
   *
   * Semeei no banco de desenvolvimento um aviso anual ativo para
   * `vitima@exemplo.test`, sem dono e sem aplicar — exatamente o que o webhook
   * grava quando alguém compra por um link que circulou e ainda não tem conta.
   * Depois:
   *
   *   1. POST /api/student/signup com aquele e-mail e NENHUM token
   *      → {"ok":true,"plano":"annual"}. A conta nasceu com o plano de outro.
   *   2. POST /api/student/pagamento noutra conta com o mesmo e-mail
   *      → {"encontrado":true,"plano":"annual"}. O botão da Conta entregava.
   *   3. GET /obrigado numa terceira
   *      → "Pronto. Está tudo seu." + "Começar agora". Sem clicar em nada.
   *
   * Quem souber o e-mail de um comprador que ainda não criou a conta leva o
   * plano dele por qualquer um dos três. E o cadastro nem é o pior: /obrigado
   * aplicava só por carregar.
   *
   * A prova é UMA: o token assinado de lib/compra.ts, que saiu no e-mail
   * "recebi o seu pagamento, falta criar a conta" no instante da compra —
   * antes de qualquer um saber que houve compra. Quem o apresenta esteve
   * naquela caixa.
   */
  const meu = 'aluno-de-agora'
  const outro = 'aluno-de-antes'
  const sem = (id: string | null) => ({ studentId: id, createdAt: new Date('2026-05-01') })

  it('sem prova, NÃO entrega o aviso que não tem dono', () => {
    expect(avisosQuePodemEntrar([sem(null)], meu, false)).toEqual([])
  })

  it('com prova, entrega o aviso que não tem dono', () => {
    expect(avisosQuePodemEntrar([sem(null)], meu, true)).toHaveLength(1)
  })

  it('sem prova, ainda entrega o aviso que JÁ é desta conta', () => {
    // É o conserto de uma falha nossa: o webhook achou o aluno pelo e-mail da
    // venda, gravou o aviso com dono, e aplicar falhou. "Já paguei e não
    // liberou" existe para este caso, e exigir token aqui o mataria — a
    // pessoa não tem token nenhum, ela comprou já tendo conta.
    expect(avisosQuePodemEntrar([sem(meu)], meu, false)).toHaveLength(1)
  })

  it('nunca entrega o aviso de OUTRA conta, nem com prova', () => {
    // Aquele aviso está pendente para outra assinatura. Quem teve esse e-mail
    // antes chegou primeiro, e o dinheiro é dele.
    expect(avisosQuePodemEntrar([sem(outro)], meu, false)).toEqual([])
    expect(avisosQuePodemEntrar([sem(outro)], meu, true)).toEqual([])
  })

  it('separa os três de uma vez, na mistura que o banco devolve', () => {
    const todos = [sem(null), sem(meu), sem(outro)]
    expect(avisosQuePodemEntrar(todos, meu, false).map(a => a.studentId)).toEqual([meu])
    expect(avisosQuePodemEntrar(todos, meu, true).map(a => a.studentId)).toEqual([null, meu])
  })

  it('e o reembolso sem dono também fica de fora, que é o lado bom disto', () => {
    /*
     * O portão não é só defesa. Sem prova, um aviso sem dono não entra NEM
     * para dar NEM para tirar — e isso é certo: um reembolso de quem pagou com
     * outro e-mail não deve derrubar o plano de uma conta que por acaso tem
     * aquele e-mail hoje. Com prova, entra, e aí `liberouAcesso` diz que não
     * libera nada — que é o conserto do commit fd6f460, intacto.
     */
    const reembolso = {
      studentId: null, createdAt: new Date('2026-06-01'),
      plan: 'free', status: 'canceled', renewsAt: null, billingRef: null,
    }
    expect(avisosQuePodemEntrar([reembolso], meu, false)).toEqual([])

    const [entrou] = avisosQuePodemEntrar([reembolso], meu, true)
    expect(liberouAcesso(planoDoAviso(entrou))).toBe(false)
  })
})

describe('as quatro telas que aplicam um pagamento guardado', () => {
  const cadastro = semComentarios(ler('app/api/student/signup/route.ts'))
  const reivindicar = semComentarios(ler('app/api/student/claim/route.ts'))
  const obrigado = semComentarios(ler('app/obrigado/page.tsx'))
  const botao = semComentarios(ler('app/api/student/pagamento/route.ts'))

  it('o portão mora na função, não em cada tela', () => {
    // O jeito de este conserto apodrecer é uma quinta tela chamar
    // `aplicarPagamentoPendente` sem saber da regra. Com o padrão em "sem
    // prova", quem esquecer o argumento erra para o lado seguro.
    const lib = semComentarios(ler('lib/pagamento.ts'))
    expect(lib).toContain('avisosQuePodemEntrar(avisos, studentId, opcoes.provado === true)')
    expect(lib).toMatch(/opcoes: \{ provado\?: boolean \} = \{\}/)
  })

  it('só o cadastro e o claim passam prova, e a prova é o TOKEN', () => {
    for (const [nome, fonte] of [['cadastro', cadastro], ['claim', reivindicar]] as const) {
      expect(fonte, nome).toContain('provado: Boolean(convidado)')
      // `convidado` vem de `emailDaCompra`, que é a verificação do HMAC. Um
      // `provado: true` solto, ou derivado do e-mail digitado, seria o furo
      // de volta com um nome melhor.
      expect(fonte, nome).toContain('emailDaCompra(')

      /*
       * E NENHUM `provado: true` SOLTO. Um só, escrito à mão numa chamada que
       * não passou pelo HMAC, é o furo de volta com um nome melhor — e é o
       * atalho tentador no dia em que alguém estiver com pressa.
       *
       * Linha por linha, e a exceção é nominal: a única chamada com `true`
       * fixo é a do convite caindo numa conta que já existe, e ela está num
       * ramo que só roda dentro de `if (convidado)`. A asserção abaixo é por
       * LINHA porque a regex `(?!.*existente)` não serve: `existente.id` vem
       * ANTES de `provado: true` na mesma linha, e um lookahead olha para
       * frente. Este teste já passou verde escrito errado.
       */
      for (const linha of fonte.split('\n')) {
        if (!linha.includes('provado: true')) continue
        expect(linha, `${nome}: ${linha.trim()}`).toContain('existente.id')
      }
    }
  })

  it('/obrigado e o botão da Conta NÃO passam prova, porque não têm nenhuma', () => {
    for (const [nome, fonte] of [['obrigado', obrigado], ['botão', botao]] as const) {
      expect(fonte, nome).toContain('aplicarPagamentoPendente(')
      expect(fonte, nome).not.toContain('provado')
    }
  })

  it('o claim lê o e-mail de DENTRO do token, como o cadastro', () => {
    // Era o furo gêmeo e ninguém tinha olhado: esta rota aplicava o pagamento
    // com o e-mail do formulário e nada mais, então quem fizesse o teste de
    // nível reivindicava a própria conta com o e-mail de um comprador.
    expect(reivindicar).toContain('const convidado = emailDaCompra(')
    expect(reivindicar).toMatch(/convidado\s*\n?\s*\? normaliseEmail\(convidado\)/)
  })

  it('marca aplicado SÓ o que entrou, senão enterra o pagamento de alguém', () => {
    /*
     * O `updateMany` era `where: { email, appliedAt: null }` — todos os avisos
     * daquele e-mail. Com o portão, os sem dono não entram; marcá-los
     * aplicados os tiraria de `pagamentosSemDono`, que é a lista do painel. O
     * pagamento ficaria sem receber E sem aparecer, que é pior do que o furo.
     */
    const lib = semComentarios(ler('lib/pagamento.ts'))
    expect(lib).toContain('where: { id: { in: permitidos.map(a => a.id) } }')
    expect(lib).not.toMatch(/updateMany\(\{\s*\n?\s*where: \{ email, appliedAt: null \}/)
  })
})

describe('"achei, e não é seu" não é "não achei nada"', () => {
  const rota = semComentarios(ler('app/api/student/pagamento/route.ts'))
  const conta = semComentarios(ler('app/learn/[studentId]/conta/view.tsx'))
  const obrigado = semComentarios(ler('app/obrigado/view.tsx'))

  it('e "sem dono" quer dizer sem dono E não aplicado', () => {
    /*
     * Pelo VALOR, não pelo texto da consulta: trocar `studentId: null` por
     * `studentId: { not: null }` à mão deixou a suíte inteira verde, e a tela
     * passaria a dizer "achei, e não é seu" a quem o aviso JÁ pertence.
     * `avisoSemDonoEsperando` usa esta mesma constante, então as duas pontas
     * não podem divergir.
     */
    expect(SEM_DONO).toEqual({ appliedAt: null, studentId: null })
    // E a função a usa, em vez de reescrever o filtro ao lado dela.
    expect(semComentarios(ler('lib/pagamento.ts'))).toContain('where: { email, ...SEM_DONO }')
  })

  it('a rota distingue os dois casos antes de responder', () => {
    expect(rota).toContain('avisoSemDonoEsperando(student.email)')
    expect(rota).toContain('compraSemConta: true')
    // Depois de tentar aplicar: perguntar antes faria a tela dizer "não é seu"
    // a quem acabou de receber o plano por um aviso com dono.
    expect(rota.indexOf('aplicarPagamentoPendente('))
      .toBeLessThan(rota.indexOf('avisoSemDonoEsperando('))
  })

  it('e não reenvia e-mail nenhum daqui', () => {
    /*
     * A auditoria pedia reenviar o convite assinado neste botão. Não faço: o
     * reenvio parece gentil e é um amplificador de phishing. Quem tomou o
     * e-mail de um comprador pediria, a cada clique, que o SERVIDOR mandasse
     * para a caixa da vítima um link que, clicado, libera o plano na conta do
     * ladrão — com o nosso remetente e o nosso texto. O token que existe é o
     * da compra, mandado antes de qualquer um saber que houve compra.
     */
    expect(rota).not.toContain('enviar(')
    expect(rota).not.toContain('tokenDaCompra')
  })

  it('as duas telas dizem a verdade nova, e apontam o caminho que existe', () => {
    for (const [nome, fonte] of [['conta', conta], ['obrigado', obrigado]] as const) {
      expect(fonte, nome).toContain('compraSemConta')
      // O e-mail da compra, pelo nome exato que está na caixa da pessoa
      // (lib/emails/falta-a-conta.ts). "Veja seu e-mail" não ajuda ninguém.
      expect(fonte, nome).toContain('falta criar a sua conta')
    }
  })

  it('e a Conta não diz mais "nenhum pagamento à espera" quando há um', () => {
    // A frase continua existindo, para o caso em que ela é verdade. O que não
    // pode é ela ser a única resposta possível.
    expect(conta).toContain('Nenhum pagamento à espera')
    const onde = conta.indexOf('Nenhum pagamento à espera')
    expect(conta.indexOf('compraSemConta')).toBeLessThan(onde)
  })

  it('o assunto citado na tela é o assunto que o e-mail realmente tem', () => {
    // Mandar a pessoa procurar um assunto que não existe é pior que não dizer
    // nada: ela procura, não acha, e conclui que não recebeu.
    const carta = ler('lib/emails/falta-a-conta.ts')
    expect(carta).toContain('falta criar a sua conta')
  })
})

describe('o convite também serve quando a conta já existe', () => {
  const cadastro = semComentarios(ler('app/api/student/signup/route.ts'))
  const tela = semComentarios(ler('app/cadastro/page.tsx'))

  it('o 409 deixou de ser um beco para quem tem o token', () => {
    /*
     * Sem isto o portão criaria uma armadilha: quem comprou, criou a conta
     * digitando o e-mail (em vez de clicar no link que chegou) e depois
     * clicou no link batia em "já existe uma conta com esse e-mail" — e não
     * tinha mais NENHUM caminho sozinho, porque o botão da Conta também passou
     * a exigir prova. O convite é a prova; só não tinha onde ser usado.
     */
    expect(cadastro).toContain('jaTinhaConta: true')
    expect(cadastro).toContain('aplicarPagamentoPendente(cleanEmail, existente.id, { provado: true })')
  })

  it('e isso acontece SÓ com token válido', () => {
    // Senão seria um oráculo: um POST por e-mail e dá para separar os que têm
    // conta dos que não. Com token, a resposta só muda para quem esteve na
    // caixa daquele e-mail.
    const ramo = cadastro.slice(cadastro.indexOf('if (convidado) {'))
    expect(ramo.indexOf('jaTinhaConta')).toBeGreaterThan(0)
    expect(cadastro.indexOf('if (convidado) {')).toBeGreaterThan(0)
    expect(cadastro.indexOf('if (convidado) {')).toBeLessThan(cadastro.indexOf('jaTinhaConta'))
  })

  it('não abre sessão, porque a senha daquela conta não passou por aqui', () => {
    const ramo = cadastro.slice(
      cadastro.indexOf('if (convidado) {'),
      cadastro.indexOf('const optedIn'),
    )
    expect(ramo).not.toContain('setStudentCookie')
    expect(ramo).toContain('select: { id: true }')
  })

  it('e a tela manda entrar, em vez de mostrar o erro de e-mail repetido', () => {
    // A CONDIÇÃO INTEIRA, e não só o nome do campo: trocar o `res.ok` por
    // `false` deixava este teste verde e a tela caindo no erro de e-mail
    // repetido — o beco de volta, com o campo lido e ignorado.
    expect(tela).toContain('if (res.ok && data.jaTinhaConta) {')
    expect(tela).toContain('setJaTinha({ plano: data.plano ?? null })')
    expect(tela).toContain('Entrar na minha conta')
    // Antes do ramo do erro, senão `setError` ganha a corrida.
    expect(tela.indexOf('data.jaTinhaConta')).toBeLessThan(tela.indexOf('setError(data.error'))
  })
})

describe('o que a tela promete sobre meio de pagamento', () => {
  // SEM COMENTÁRIOS: o comentário que explica a regra da Kiwify cita
  // "parcelados em até 12x", e a primeira versão deste teste falhou contra a
  // própria prosa que o justifica. O que a pessoa lê é o que está fora deles.
  const planos = semComentarios(ler('app/learn/[studentId]/assinar/view.tsx'))
  const vendas = semComentarios(ler('app/ingles-para-morar-fora/page.tsx'))

  it('não promete parcelamento, porque o mensal não pode ser parcelado', () => {
    /**
     * A central de ajuda da Kiwify, em "como criar um produto de assinatura"
     * (atualizada em 03/11/2026, lida direto na fonte): "Os planos ACIMA DE
     * BIMESTRAL podem ser parcelados também, sendo que a quantidade máxima de
     * parcelas é o número de meses do plano."
     *
     * As duas telas diziam "Pix, boleto ou cartão parcelado" — e a frase da
     * tela de planos fica embaixo dos DOIS planos. Metade do que o LinguaKit
     * vende é o mensal de R$ 19,90, que por regra da plataforma não aceita
     * parcelamento nenhum. É promessa que não se cumpre, numa tela de
     * pagamento.
     *
     * O ANUAL pode, em até 12x — mas isso é um botão no painel do produto, não
     * um fato da plataforma. Quando o Marcos confirmar que ligou, a frase do
     * ramo anual ganha o "em até Nx" e este teste passa a olhar só o mensal.
     */
    for (const [nome, fonte] of [['planos', planos], ['vendas', vendas]] as const) {
      expect(fonte, nome).not.toContain('cartão parcelado')
      expect(fonte, nome).not.toMatch(/parcelad[oa]s? em até/)
    }
  })

  it('e continua dizendo o que a Kiwify documenta que aceita', () => {
    // "Os produtos de assinatura aceitam boleto bancário e pix? Sim", da mesma
    // página. Tirar o parcelamento não podia virar tirar a informação toda:
    // quem não tem cartão precisa saber que dá para comprar.
    expect(planos).toContain('Pix, boleto ou cartão')
    expect(vendas).toContain('Pix, boleto ou cartão')
  })
})
