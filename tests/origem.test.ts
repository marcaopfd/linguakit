import { describe, expect, it } from 'vitest'
import { LIMITE, SEM_ORIGEM, comoTexto, lerDaUrl, lerGuardado, limparReferencia, limparValor, normalizar } from '@/lib/origem'
import { porOrigem, totais } from '@/lib/atribuicao'

const EM_DIA = { plan: 'annual', planStatus: 'active', renewsAt: new Date('2099-01-01') }
const LIVRE = { plan: 'free', planStatus: 'active', renewsAt: null }

describe('de onde a pessoa veio', () => {
  it('lê a origem de uma URL de anúncio', () => {
    const o = lerDaUrl('https://lingua-kit.com.br/?utm_source=meta&utm_campaign=Morar-Fora-01&utm_content=video-dublin')
    expect(o).toEqual({ origem: 'meta', campanha: 'morar-fora-01', conteudo: 'video-dublin', referencia: null })
  })

  it('ignora campanha e criativo soltos, sem origem', () => {
    // Sem utm_source não dá para dizer de onde veio, e guardar o resto
    // encheria o painel de linha sem dono.
    expect(lerDaUrl('https://lingua-kit.com.br/?utm_campaign=x&utm_content=y')).toBeNull()
  })

  it('não se perde numa URL quebrada', () => {
    expect(lerDaUrl('nao e uma url')).toBeNull()
  })

  it('junta maiúsculas e minúsculas na mesma linha', () => {
    // "Meta", "meta" e "META" são a mesma campanha e seriam três linhas no
    // relatório — o jeito mais fácil de um número parecer pior do que é.
    expect(limparValor('META')).toBe('meta')
    expect(limparValor('  Morar Fora 01 ')).toBe('morar-fora-01')
  })
})

describe('texto de URL é de quem clicou, não de quem escreveu o anúncio', () => {
  it('não deixa passar HTML', () => {
    const sujo = limparValor('<script>alert(1)</script>')
    expect(sujo).not.toContain('<')
    expect(sujo).not.toContain('>')
    expect(sujo).not.toContain('/')
  })

  it('não deixa passar aspas nem ponto-e-vírgula', () => {
    for (const ruim of ["'; DROP TABLE", '"onerror="', '`x`']) {
      const limpo = limparValor(ruim) ?? ''
      expect(limpo, ruim).toMatch(/^[a-z0-9._-]*$/)
    }
  })

  it('corta o que for comprido demais', () => {
    const limpo = limparValor('a'.repeat(5000))
    expect(limpo!.length).toBe(LIMITE)
  })

  it('devolve nulo quando não sobra nada de útil', () => {
    expect(limparValor('!!!')).toBeNull()
    expect(limparValor('   ')).toBeNull()
    expect(limparValor(42)).toBeNull()
    expect(limparValor(null)).toBeNull()
  })

  it('normalizar aceita qualquer lixo vindo do navegador', () => {
    expect(normalizar(null)).toEqual(SEM_ORIGEM)
    expect(normalizar('texto')).toEqual(SEM_ORIGEM)
    expect(normalizar({ origem: 'meta', campanha: '<b>x</b>', conteudo: null }))
      .toEqual({ origem: 'meta', campanha: 'b-x-b', conteudo: null, referencia: null })
    // Sem origem válida, nada entra: evita linha órfã no painel.
    expect(normalizar({ campanha: 'x' })).toEqual(SEM_ORIGEM)
  })

  it('mas a referência sozinha vale, porque ela também é resposta', () => {
    // Campanha solta não diz de onde veio; "veio do instagram.com", sim.
    expect(normalizar({ referencia: 'instagram.com' }))
      .toEqual({ ...SEM_ORIGEM, referencia: 'instagram.com' })
  })
})

describe('quanto cada origem trouxe', () => {
  const alunos = [
    { origem: 'meta', campanha: 'morar-fora', conteudo: 'a', referencia: null, ...EM_DIA },
    { origem: 'meta', campanha: 'morar-fora', conteudo: 'a', referencia: null, ...LIVRE },
    { origem: 'meta', campanha: 'morar-fora', conteudo: 'a', referencia: null, ...LIVRE },
    { origem: 'meta', campanha: 'morar-fora', conteudo: 'b', referencia: null, ...LIVRE },
    { origem: 'youtube', campanha: null, conteudo: null, referencia: null, ...EM_DIA },
    { origem: 'youtube', campanha: null, conteudo: null, referencia: null, ...EM_DIA },
    { origem: null, campanha: null, conteudo: null, referencia: null, ...EM_DIA },
    { origem: null, campanha: null, conteudo: null, referencia: null, ...LIVRE },
  ]

  it('separa criativo de criativo, e não só canal de canal', () => {
    // A decisão com R$ 30/dia é "qual CRIATIVO desligar". "meta" sozinho não
    // responde isso.
    const linhas = porOrigem(alunos)
    const rotulos = linhas.map(l => l.rotulo)
    expect(rotulos).toContain('meta · morar-fora · a')
    expect(rotulos).toContain('meta · morar-fora · b')
  })

  it('conta assinante por assinaturaValendo, e não por plan !== free', () => {
    const linhas = porOrigem(alunos)
    const yt = linhas.find(l => l.origem === 'youtube')!
    expect(yt.assinantes).toBe(2)
    expect(yt.cadastros).toBe(2)
    expect(yt.conversao).toBe(100)
  })

  it('não conta quem pausou nem quem venceu', () => {
    // A regra de quem é assinante mora em lib/plano.ts, e é ela que vale —
    // reescrevê-la aqui criaria uma segunda verdade sobre quem paga.
    const linhas = porOrigem([
      { origem: 'meta', campanha: null, conteudo: null, referencia: null, plan: 'annual', planStatus: 'paused', renewsAt: new Date('2099-01-01') },
      { origem: 'meta', campanha: null, conteudo: null, referencia: null, plan: 'monthly', planStatus: 'active', renewsAt: new Date('2020-01-01') },
    ])
    expect(linhas[0].assinantes).toBe(0)
    expect(linhas[0].cadastros).toBe(2)
  })

  it('põe quem traz quem paga em cima, e "direto" no fim', () => {
    // "direto" é o resto, não um canal. No topo ele esconderia as campanhas.
    const linhas = porOrigem(alunos)
    expect(linhas[0].origem).toBe('youtube')
    expect(linhas[linhas.length - 1].rotulo).toBe('direto')
  })

  it('soma o total sem perder ninguém', () => {
    const t = totais(porOrigem(alunos))
    expect(t.cadastros).toBe(alunos.length)
    expect(t.assinantes).toBe(4)
  })

  it('aguenta base vazia sem dividir por zero', () => {
    expect(porOrigem([])).toEqual([])
    expect(totais([])).toEqual({ cadastros: 0, assinantes: 0, conversao: 0 })
  })

  it('chama de "direto" quem chegou sem campanha e sem referência', () => {
    expect(comoTexto(SEM_ORIGEM)).toBe('direto')
  })

  it('e quando sabe o site de onde veio, diz qual', () => {
    // "Direto" era a maior linha do painel e não dizia nada: ali dentro
    // estavam o link da bio do Instagram, o Google, o WhatsApp do amigo e
    // quem digitou o endereço. Decidir anúncio com esse número é decidir no
    // escuro.
    expect(comoTexto({ ...SEM_ORIGEM, referencia: 'instagram.com' })).toBe('via instagram.com')
  })
})

describe('a janela de trinta dias', () => {
  const EM = '2026-12-01T10:00:00.000Z'
  const guardado = (dados: object) => JSON.stringify({ em: EM, ...dados })

  it('vale dentro do prazo', () => {
    // O caso que a memória de aba perdia: a pessoa vê o anúncio, pensa, e
    // volta duas semanas depois para comprar. Era contado como "direto".
    const lido = lerGuardado(guardado({ origem: 'meta', campanha: 'morar-fora', conteudo: 'a' }), new Date('2026-12-15T10:00:00Z'))
    expect(lido?.origem).toBe('meta')
    expect(lido?.conteudo).toBe('a')
  })

  it('expira depois dele', () => {
    // Trinta dias é a janela; no dia trinta e um o registro é lixo, e dar
    // crédito a um anúncio de mês passado é pior do que dizer "direto".
    expect(lerGuardado(guardado({ origem: 'meta' }), new Date('2027-01-05T10:00:00Z'))).toBeNull()
  })

  it('não confia em registro sem data', () => {
    // Formato velho, de quando isto morava na sessão e não guardava data.
    // Validade desconhecida é pior do que origem nenhuma.
    expect(lerGuardado(JSON.stringify({ origem: 'meta' }))).toBeNull()
  })

  it('nem em registro com data do futuro', () => {
    // Relógio do aparelho errado, ou alguém mexendo no armazenamento à mão.
    expect(lerGuardado(guardado({ origem: 'meta' }), new Date('2026-11-01T10:00:00Z'))).toBeNull()
  })

  it('aguenta lixo sem jogar', () => {
    expect(lerGuardado(null)).toBeNull()
    expect(lerGuardado('')).toBeNull()
    expect(lerGuardado('{ isto não é json')).toBeNull()
    expect(lerGuardado(guardado({}))).toBeNull()
  })
})

describe('o site de onde a pessoa veio', () => {
  it('guarda só o host, nunca a URL inteira', () => {
    /**
     * A URL de referência costuma trazer a busca que a pessoa fez, e às
     * vezes um identificador da sessão dela no outro site. Para responder
     * "o Instagram traz gente?" o host basta; o resto é só risco guardado
     * no banco de um curso de inglês.
     */
    expect(limparReferencia('https://www.google.com/search?q=como+morar+na+irlanda', 'lingua-kit.com.br'))
      .toBe('google.com')
    expect(limparReferencia('https://l.instagram.com/?u=algo&e=XYZ', 'lingua-kit.com.br'))
      .toBe('l.instagram.com')
  })

  it('não conta navegação dentro do próprio site', () => {
    // Sem isto, toda segunda página viraria uma visita vinda de fora.
    expect(limparReferencia('https://lingua-kit.com.br/ingles-para-morar-fora', 'lingua-kit.com.br')).toBeNull()
    expect(limparReferencia('https://www.lingua-kit.com.br/', 'lingua-kit.com.br')).toBeNull()
  })

  it('aguenta não haver referência', () => {
    expect(limparReferencia('', 'lingua-kit.com.br')).toBeNull()
    expect(limparReferencia(undefined, 'lingua-kit.com.br')).toBeNull()
    expect(limparReferencia('isto não é url', 'lingua-kit.com.br')).toBeNull()
  })
})
