import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { assinaturaValendo, jaVenceu, motivoDoBloqueio, podeAbrir, venceuEm } from '@/lib/plano'

const livre = { plan: 'free', planStatus: 'active', renewsAt: null }
const emDia = { plan: 'annual', planStatus: 'active', renewsAt: new Date('2099-01-01') }
const pausado = { plan: 'annual', planStatus: 'paused', renewsAt: new Date('2099-01-01') }
const vencido = { plan: 'monthly', planStatus: 'active', renewsAt: new Date('2020-01-01') }

describe('o portão do plano', () => {
  it('deixa o curso Geral, a palavra e a revisão abertos em TODO estado de plano', () => {
    /*
     * É o que já estava construído e pago: dar custa zero e prova o produto.
     *
     * Em todo estado, e não só para quem nunca pagou: estes três são a
     * promessa de "grátis para sempre" que a página de vendas faz, e a pessoa
     * que mais precisa dela é justamente a que cancelou ou deixou vencer. Se
     * algum dia alguém mover um deles para o lado pago, é AQUI que o teste
     * fica vermelho — a régua não tem outro guarda, porque nenhuma tela
     * pergunta por estes três (elas simplesmente abrem).
     */
    const gratis = [{ tipo: 'curso-geral' }, { tipo: 'palavra-do-dia' }, { tipo: 'revisao' }] as const
    const estados = { livre, emDia, pausado, vencido, 'aluno antigo sem campos': {} }

    for (const [nome, aluno] of Object.entries(estados)) {
      for (const recurso of gratis) {
        expect(podeAbrir(aluno, recurso), `${recurso.tipo} para ${nome}`).toBe(true)
      }
    }
  })

  it('abre o primeiro módulo de cada trilha para quem não paga', () => {
    expect(podeAbrir(livre, { tipo: 'modulo-de-trilha', numero: 1 })).toBe(true)
    expect(podeAbrir(livre, { tipo: 'modulo-de-trilha', numero: 2 })).toBe(false)
  })

  it('cobra pelas conversas e pelo kit', () => {
    expect(podeAbrir(livre, { tipo: 'simulacao', livre: false })).toBe(false)
    expect(podeAbrir(livre, { tipo: 'kit-de-bolso' })).toBe(false)
    expect(podeAbrir(emDia, { tipo: 'simulacao', livre: false })).toBe(true)
    expect(podeAbrir(emDia, { tipo: 'kit-de-bolso' })).toBe(true)
  })

  it('abre tudo para quem está em dia', () => {
    expect(podeAbrir(emDia, { tipo: 'modulo-de-trilha', numero: 8 })).toBe(true)
  })

  it('fecha o pago de quem pausou, sem cancelar nada', () => {
    // Pausar é para quem assinou por causa de uma viagem que acabou: o acesso
    // pago para, mas a conta e o progresso continuam de pé.
    expect(assinaturaValendo(pausado)).toBe(false)
    expect(podeAbrir(pausado, { tipo: 'simulacao', livre: false })).toBe(false)
    expect(podeAbrir(pausado, { tipo: 'curso-geral' })).toBe(true)
    expect(podeAbrir(pausado, { tipo: 'modulo-de-trilha', numero: 1 })).toBe(true)
  })

  it('honra o período já pago e nem um dia a mais', () => {
    expect(assinaturaValendo(vencido)).toBe(false)
    expect(assinaturaValendo(emDia)).toBe(true)

    const ultimoDia = { plan: 'monthly', planStatus: 'active', renewsAt: new Date('2026-03-10T12:00:00Z') }
    expect(assinaturaValendo(ultimoDia, new Date('2026-03-10T11:59:00Z'))).toBe(true)
    expect(assinaturaValendo(ultimoDia, new Date('2026-03-10T12:01:00Z'))).toBe(false)
  })

  it('trata aluno antigo, sem nenhum campo de plano, como gratuito', () => {
    // A migração não pode mudar o comportamento de quem já existia.
    expect(podeAbrir({}, { tipo: 'curso-geral' })).toBe(true)
    expect(podeAbrir({}, { tipo: 'simulacao', livre: false })).toBe(false)
  })

  it('diz por que fechou, para a tela não inventar outra regra', () => {
    expect(motivoDoBloqueio(livre, { tipo: 'simulacao', livre: false })).toBe('pago')
    expect(motivoDoBloqueio(pausado, { tipo: 'simulacao', livre: false })).toBe('pausado')
    expect(motivoDoBloqueio(emDia, { tipo: 'simulacao', livre: false })).toBeNull()
  })
})

describe('o que a tela de planos diz depois do cancelamento', () => {
  const view = readFileSync(
    join(__dirname, '..', 'app/learn/[studentId]/assinar/view.tsx'),
    'utf8',
  )

  it('não promete renovação para quem cancelou', () => {
    // Quem acabou de cancelar lia "renova em 26/12" e entendia "cancelei e
    // vai cobrar de novo" — então cancelava outra vez, ou pedia reembolso
    // achando que não tinha funcionado. O acesso continuar é o certo; dizer
    // que vai renovar é que estava errado.
    expect(view).toContain('não renova')
    expect(view).toContain('Não haverá nova cobrança')
  })

  it('decide pelo estado, e não mostra a mesma frase para os dois casos', () => {
    expect(view).toContain("const cancelado = estado === 'canceled'")
    expect(view).toMatch(/cancelado\s*\n?\s*\?\s*` · vale até/)
  })
})

describe('o que a tela da Conta diz depois do cancelamento', () => {
  /*
   * A MESMA correção que /assinar recebeu, na outra tela — e era a tela de
   * quem vem conferir se o cancelamento pegou. Com `estado: 'canceled'` e o
   * período pago ainda correndo, `valendo` é true, e a Conta mostrava o selo
   * verde "ativo" e "Renova em 15/03/2027". Não renova: ele cancelou.
   */
  const view = readFileSync(
    join(__dirname, '..', 'app/learn/[studentId]/conta/view.tsx'),
    'utf8',
  )

  it('decide pelo estado, como a outra tela', () => {
    expect(view).toContain("const cancelado = estado === 'canceled' && valendo")
  })

  it('não mostra o selo de ativo para quem cancelou', () => {
    const selo = view.slice(view.indexOf('{valendo && ('), view.indexOf('{renovaEm && ('))
    expect(selo).toContain('cancelado ? (')
    // O "ativo" continua existindo — no outro galho.
    expect(selo.indexOf("'cancelado'")).toBeLessThan(selo.indexOf("'ativo'"))
  })

  it('e não promete renovação: diz até quando o acesso vai', () => {
    const data = view.slice(view.indexOf('{renovaEm && ('))
    expect(data.slice(0, 600)).toContain('Acesso até ')
    expect(data.slice(0, 600)).toContain('Access until ')
  })
})

describe('acesso depois de cancelar', () => {
  it('vale até o fim do período já pago, não até o dia do cancelamento', () => {
    // É o que a pessoa comprou. Cortar no dia do cancelamento seria ficar
    // com dinheiro sem entregar o mês.
    const daquiAUmMes = new Date(Date.now() + 30 * 864e5)
    const cancelado = { plan: 'monthly', planStatus: 'canceled', renewsAt: daquiAUmMes }
    expect(assinaturaValendo(cancelado)).toBe(true)
    expect(podeAbrir(cancelado, { tipo: 'simulacao', livre: false })).toBe(true)
  })

  it('e acaba quando esse período acaba', () => {
    const ontem = new Date(Date.now() - 864e5)
    const vencido = { plan: 'monthly', planStatus: 'canceled', renewsAt: ontem }
    expect(assinaturaValendo(vencido)).toBe(false)
    expect(podeAbrir(vencido, { tipo: 'simulacao', livre: false })).toBe(false)
    // Mas o curso grátis continua aberto: cancelar não tira o que nunca foi pago.
    expect(podeAbrir(vencido, { tipo: 'curso-geral' })).toBe(true)
  })
})

describe('quem já pagou e deixou acabar', () => {
  const nuncaPagou = { plan: 'free', planStatus: 'active', renewsAt: null }
  const acabou = { plan: 'monthly', planStatus: 'active', renewsAt: new Date('2020-01-01') }
  const cancelouEAcabou = { plan: 'annual', planStatus: 'canceled', renewsAt: new Date('2020-01-01') }
  const pausado = { plan: 'annual', planStatus: 'paused', renewsAt: new Date('2099-01-01') }
  const recurso = { tipo: 'modulo-de-trilha', numero: 3 } as const

  it('não vê a mesma tela de quem nunca pagou', () => {
    // Era o defeito: os dois recebiam "isto faz parte do plano completo".
    // Quem pagou SABE que faz parte — ele usou.
    expect(motivoDoBloqueio(nuncaPagou, recurso)).toBe('pago')
    expect(motivoDoBloqueio(acabou, recurso)).toBe('vencido')
    expect(motivoDoBloqueio(cancelouEAcabou, recurso)).toBe('vencido')
  })

  it('pausado continua pausado, e não vencido', () => {
    // Pausa tem data futura: não acabou, está suspenso.
    expect(motivoDoBloqueio(pausado, recurso)).toBe('pausado')
  })

  it('quem está em dia não é bloqueado por motivo nenhum', () => {
    expect(motivoDoBloqueio(emDia, recurso)).toBe(null)
  })

  it('jaVenceu só vale para quem teve plano', () => {
    expect(jaVenceu(nuncaPagou)).toBe(false)
    expect(jaVenceu({ plan: 'monthly', planStatus: 'active', renewsAt: null })).toBe(false)
    expect(jaVenceu(acabou)).toBe(true)
    expect(jaVenceu(emDia)).toBe(false)
  })

  it('devolve a data para a tela poder dizê-la', () => {
    // Sem a data a tela diria "terminou" sem dizer quando, que é pior do que
    // não dizer nada: a pessoa não sabe se foi ontem ou em março.
    expect(venceuEm(acabou)?.toISOString()).toBe(new Date('2020-01-01').toISOString())
    expect(venceuEm(nuncaPagou)).toBe(null)
    expect(venceuEm(emDia)).toBe(null)
  })
})

describe('as telas pedem ao banco o que a régua precisa', () => {
  // Armadilha silenciosa: AlunoComPlano tem tudo opcional, então uma página
  // que esquecesse de buscar `plan` e `renewsAt` compilaria, nunca mostraria
  // "vencido", e nenhum teste de tipo reclamaria. Só um aluno percebendo a
  // tela errada — e ele não tem como avisar.
  const telas = [
    'app/learn/[studentId]/trilha/[trilha]/[modulo]/page.tsx',
    'app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/page.tsx',
    'app/learn/[studentId]/musicas/[videoId]/page.tsx',
  ]
  for (const tela of telas) {
    it(`${tela.split('/').slice(-2).join('/')} busca plan e renewsAt`, () => {
      const src = readFileSync(join(process.cwd(), tela), 'utf-8')
      expect(src).toContain('plan: true')
      expect(src).toContain('renewsAt: true')
      expect(src).toContain('venceuEm(student)')
    })
  }
})
