import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { linkDoCheckout } from '@/lib/kiwify'
import { avisoQueVale, liberouAcesso, planoDoAviso, type AvisoGuardado } from '@/lib/pagamento'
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
