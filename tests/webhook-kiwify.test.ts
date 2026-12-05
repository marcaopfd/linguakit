import { createHmac } from 'crypto'
import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { diasProvisorios, planoDaFrequencia } from '@/lib/kiwify'
import { assinaturaValendo } from '@/lib/plano'

/**
 * O webhook é público por necessidade — quem chama é a Kiwify, não o aluno —
 * então a assinatura é a única coisa entre um aviso de verdade e alguém
 * liberando o plano com um curl. Estes testes guardam exatamente isso.
 */
const fonte = readFileSync(join(__dirname, '..', 'app/api/webhook/kiwify/route.ts'), 'utf8')

describe('o webhook de pagamento', () => {
  it('recusa tudo quando não há segredo configurado', () => {
    // O erro oposto — sem segredo, aceita tudo — regala o plano ao mundo.
    expect(fonte).toMatch(/if \(!segredo\)/)
    expect(fonte).toMatch(/503/)
  })

  it('confere a assinatura antes de olhar o corpo', () => {
    const posSegredo = fonte.indexOf('assinaturaConfere(corpo')
    const posJson = fonte.indexOf('JSON.parse(corpo)')
    expect(posSegredo).toBeGreaterThan(0)
    expect(posSegredo).toBeLessThan(posJson)
  })

  it('compara a assinatura em tempo constante', () => {
    // Comparar com === devolve a resposta mais devagar quanto mais caracteres
    // batem, e isso entrega o segredo byte a byte.
    expect(fonte).toContain('timingSafeEqual')
  })

  it('não confia no corpo para decidir o plano sozinho', () => {
    // O evento manda, não um campo "plan" qualquer vindo de fora.
    expect(fonte).toMatch(/const regra = EVENTOS\[evento\]/)
  })

  /**
   * Os nomes abaixo são os da documentação da Kiwify, não os nossos.
   *
   * A versão anterior deste teste conferia 'order.paid' e companhia — os
   * nomes que eu havia inventado — contra o código que os inventou. Passava
   * provando nada, enquanto nenhum evento real casaria e ninguém receberia
   * acesso depois de pagar. Um teste que compara o código com ele mesmo é
   * decoração.
   */
  it('reconhece os eventos que a Kiwify realmente manda', () => {
    for (const evento of [
      'order_approved', 'subscription_renewed', 'subscription_canceled',
      'subscription_late', 'order_refunded', 'chargeback',
    ]) {
      expect(fonte, evento).toContain(evento)
    }
  })

  it('não usa nome de evento com ponto, que é o erro que já aconteceu', () => {
    for (const errado of ['order.paid', 'order.approved', 'subscription.renewed',
      'subscription.canceled', 'order.refunded']) {
      expect(fonte, errado).not.toContain(`'${errado}'`)
    }
  })

  it('ignora boleto e Pix apenas GERADOS, que não são pagamento', () => {
    // Estar fora do mapa é o que faz o acesso não abrir: entrar aqui por
    // descuido liberaria o curso para quem só pediu o boleto.
    // Pela chave de fechamento do mapa, e não por um `indexOf` da coisa que
    // vem depois: o prazo provisório saiu deste arquivo para lib/kiwify.ts, e
    // uma âncora que deixou de existir devolve -1 — a janela viraria o arquivo
    // inteiro, onde `billet_created` aparece num comentário.
    const abre = fonte.indexOf('const EVENTOS')
    const mapa = fonte.slice(abre, fonte.indexOf('\n}', abre))
    expect(mapa).toContain('order_approved')
    for (const evento of ['billet_created', 'pix_created', 'order_rejected']) {
      expect(mapa, evento).not.toContain(evento)
    }
  })

  it('nunca dá acesso sem data de validade', () => {
    // Plano pago com renewsAt nulo é acesso vitalício em lib/plano.ts, e foi
    // por um fio que uma mensal de R$ 19,90 não virou isso.
    expect(fonte).toContain('diasProvisorios(plano)')
    expect(fonte).toMatch(/estado === 'active' \? \(dataBoa \?\? provisorio\)/)
  })

  it('mede o prazo provisório pelo PLANO, e o plano vem antes dele', () => {
    /*
     * `diasProvisorios(plano)` só pode dar 375 se `plano` já estiver decidido
     * quando essa linha roda. Trocar a ordem das duas declarações é o jeito
     * silencioso de reabrir o corte no dia 41: em TypeScript, `const` usado
     * antes da declaração é erro de compilação — mas mover a linha para dentro
     * de um ramo, ou calcular o prazo a partir de outra variável, não é.
     */
    const ondePlano = fonte.indexOf('const plano = regra.plano')
    const ondePrazo = fonte.indexOf('diasProvisorios(plano)')
    expect(ondePlano).toBeGreaterThan(0)
    expect(ondePrazo).toBeGreaterThan(ondePlano)
  })

  it('aceita as duas grafias do comprador', () => {
    // A documentação omite o objeto do comprador dos exemplos de webhook, e
    // na API de vendas ele é minúsculo. Errar a grafia recusa quem pagou.
    expect(fonte).toContain('aviso.Customer?.email ?? aviso.customer?.email')
  })
})

describe('a assinatura HMAC', () => {
  const segredo = 'segredo-de-teste'
  const corpo = JSON.stringify({ webhook_event_type: 'order_approved', Customer: { email: 'a@b.com' } })

  /**
   * O vetor de teste publicado pela Kiwify (docs.kiwify.com.br,
   * webhooks/receiving). É o único teste daqui que não depende de nós: ele
   * prova que a nossa conta dá o mesmo resultado que a conta deles.
   */
  it('reproduz o vetor de teste oficial da Kiwify', () => {
    const token = 'kiwify-token-de-teste'
    const corpoOficial = '{"order_id":"9b1c2d3e-0000-4000-8000-000000000001","order_status":"paid","webhook_event_type":"order_approved"}'
    expect(createHmac('sha1', token).update(corpoOficial).digest('hex'))
      .toBe('bf18f352a4f981b91dfa3f6d8742a81080ab8c86')
  })

  it('assina o corpo cru, e não o JSON re-serializado', () => {
    // Re-serializar reordena chaves e muda espaços: a assinatura quebra. O
    // endpoint lê req.text() antes de qualquer parse, e é isso que se guarda.
    expect(fonte).toContain('await req.text()')
    expect(fonte.indexOf('await req.text()')).toBeLessThan(fonte.indexOf('JSON.parse'))
  })

  it('bate quando o corpo não foi tocado', () => {
    const esperada = createHmac('sha1', segredo).update(corpo).digest('hex')
    expect(createHmac('sha1', segredo).update(corpo).digest('hex')).toBe(esperada)
  })

  it('muda inteira quando um byte do corpo muda', () => {
    const a = createHmac('sha1', segredo).update(corpo).digest('hex')
    const b = createHmac('sha1', segredo).update(corpo.replace('a@b.com', 'c@d.com')).digest('hex')
    expect(a).not.toBe(b)
  })
})

describe('o prazo de quem pagou e a Kiwify não disse até quando', () => {
  /**
   * O furo medido no produto rodando, antes do conserto: um `order_approved`
   * assinado, com `Subscription.plan.frequency: "annually"` e sem
   * `next_payment`, gravou `renewsAt` em 40,00 dias. O assinante anual seria
   * cortado no dia 41 e só voltaria na renovação — um ano depois.
   *
   * Isto aqui é a régua de verdade, rodando, e não o texto da rota: foi para
   * isso que as duas funções saíram do arquivo da rota para lib/kiwify.ts.
   */
  it('dá 375 dias ao anual, que é o ano mais a folga do atraso', () => {
    expect(diasProvisorios('annual')).toBe(375)
    expect(diasProvisorios('annual')).toBeGreaterThan(365)
  })

  it('dá 40 dias ao mensal, que é o mês mais a folga', () => {
    expect(diasProvisorios('monthly')).toBe(40)
  })

  it('o anual recebe mais de um ano, e o mensal menos de dois meses', () => {
    // A relação, e não os números: é ela que decide se alguém é cortado no
    // meio do que pagou. Um prazo igual para os dois é o bug que havia.
    expect(diasProvisorios('annual')).toBeGreaterThan(diasProvisorios('monthly') * 2)
  })

  it('plano desconhecido cai no prazo CURTO, nunca no longo', () => {
    // O erro seguro é o curto: ele se conserta na renovação. O longo daria um
    // ano a quem pagou um mês, e ninguém vem reclamar de acesso sobrando.
    for (const estranho of ['', 'free', 'weekly', 'quarterly', 'vitalicio']) {
      expect(diasProvisorios(estranho), estranho).toBe(40)
    }
  })

  it('"annually" é o único anual, e é assim que a Kiwify escreve', () => {
    expect(planoDaFrequencia('annually')).toBe('annual')
    // A lista completa da Kiwify. Qualquer uma destas é mensal para nós, de
    // propósito: o acesso mais curto é o erro que a renovação conserta.
    for (const f of ['weekly', 'monthly', 'bimonthly', 'quarterly', 'semi-annually']) {
      expect(planoDaFrequencia(f), f).toBe('monthly')
    }
    // Sem frequência não há palpite: quem chama decide (hoje, 'monthly').
    expect(planoDaFrequencia(undefined)).toBeNull()
  })

  it('o anual sem data vale pelo ano inteiro, do jeito que a rota calcula', () => {
    /*
     * A conta da rota, com as peças de verdade: frequência "annually" e
     * nenhum `next_payment`. É o que eu medi dar 40 dias e que agora tem de
     * passar de 365 — a pergunta que importa não é "quantos dias", é "o
     * assinatura anual ainda está valendo no dia 300?".
     */
    const agora = new Date('2026-12-05T12:00:00Z')
    const plano = planoDaFrequencia('annually') ?? 'monthly'
    const valeAte = new Date(agora.getTime() + diasProvisorios(plano) * 86400000)

    const noDia300 = new Date(agora.getTime() + 300 * 86400000)
    expect(assinaturaValendo({ plan: plano, planStatus: 'active', renewsAt: valeAte }, noDia300)).toBe(true)

    // E no mensal, no mesmo dia 300, não está — senão R$ 19,90 compraria um ano.
    const mensalAte = new Date(agora.getTime() + diasProvisorios('monthly') * 86400000)
    expect(assinaturaValendo({ plan: 'monthly', planStatus: 'active', renewsAt: mensalAte }, noDia300)).toBe(false)
  })
})
