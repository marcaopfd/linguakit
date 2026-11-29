import { describe, expect, it } from 'vitest'
import { LIMITE, comoTexto, lerDaUrl, limparValor, normalizar } from '@/lib/origem'
import { porOrigem, totais } from '@/lib/atribuicao'

const EM_DIA = { plan: 'annual', planStatus: 'active', renewsAt: new Date('2099-01-01') }
const LIVRE = { plan: 'free', planStatus: 'active', renewsAt: null }

describe('de onde a pessoa veio', () => {
  it('lê a origem de uma URL de anúncio', () => {
    const o = lerDaUrl('https://lingua-kit.com.br/?utm_source=meta&utm_campaign=Morar-Fora-01&utm_content=video-dublin')
    expect(o).toEqual({ origem: 'meta', campanha: 'morar-fora-01', conteudo: 'video-dublin' })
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
    expect(normalizar(null)).toEqual({ origem: null, campanha: null, conteudo: null })
    expect(normalizar('texto')).toEqual({ origem: null, campanha: null, conteudo: null })
    expect(normalizar({ origem: 'meta', campanha: '<b>x</b>', conteudo: null }))
      .toEqual({ origem: 'meta', campanha: 'b-x-b', conteudo: null })
    // Sem origem válida, nada entra: evita linha órfã no painel.
    expect(normalizar({ campanha: 'x' })).toEqual({ origem: null, campanha: null, conteudo: null })
  })
})

describe('quanto cada origem trouxe', () => {
  const alunos = [
    { origem: 'meta', campanha: 'morar-fora', conteudo: 'a', ...EM_DIA },
    { origem: 'meta', campanha: 'morar-fora', conteudo: 'a', ...LIVRE },
    { origem: 'meta', campanha: 'morar-fora', conteudo: 'a', ...LIVRE },
    { origem: 'meta', campanha: 'morar-fora', conteudo: 'b', ...LIVRE },
    { origem: 'youtube', campanha: null, conteudo: null, ...EM_DIA },
    { origem: 'youtube', campanha: null, conteudo: null, ...EM_DIA },
    { origem: null, campanha: null, conteudo: null, ...EM_DIA },
    { origem: null, campanha: null, conteudo: null, ...LIVRE },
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
      { origem: 'meta', campanha: null, conteudo: null, plan: 'annual', planStatus: 'paused', renewsAt: new Date('2099-01-01') },
      { origem: 'meta', campanha: null, conteudo: null, plan: 'monthly', planStatus: 'active', renewsAt: new Date('2020-01-01') },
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

  it('chama de "direto" quem chegou sem campanha', () => {
    expect(comoTexto({ origem: null, campanha: null, conteudo: null })).toBe('direto')
  })
})
