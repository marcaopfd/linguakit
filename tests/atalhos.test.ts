import { describe, expect, it } from 'vitest'
import { atalhosDoAluno, chaveDaUnidade, proximaConversa, proximaUnidade } from '@/lib/atalhos'
import { toCourseIndex } from '@/lib/curriculum-index'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { uiStrings } from '@/lib/ui-strings'

const EN = toCourseIndex(EN_MODULES)
const PT = toCourseIndex(MODULES)
const t = uiStrings('pt-BR')

function grade(over: Partial<Parameters<typeof atalhosDoAluno>[0]> = {}) {
  return atalhosDoAluno({
    studentId: 'aluno1',
    modules: EN,
    feitas: new Set<string>(),
    temTrilhas: true,
    trilhaAtiva: 'geral',
    paraRevisar: 0,
    musicas: 40,
    t,
    ...over,
  })
}

describe('para onde o portal deixa o aluno ir', () => {
  it('NÃO oferece as Músicas a quem estuda português, porque a página não existe para ele', () => {
    /**
     * ESTE TESTE JÁ DISSE O CONTRÁRIO, e estava errado — vale contar como,
     * porque o erro é fácil de repetir.
     *
     * O defeito original era real: as Músicas só apareciam dentro do
     * componente das trilhas, e quem estudava português não tinha caminho
     * nenhum até elas. O conserto foi pôr o atalho para todo mundo.
     *
     * Só que o destino não existe para esse aluno. `/learn/<id>/musicas`
     * responde `notFound()` quando o curso não é 'en', e está escrito na
     * própria rota por quê: são quarenta músicas EM INGLÊS escolhidas para
     * quem fala português. Para quem está aprendendo português elas não
     * ensinam nada, e o dia em que o curso de português tiver as suas, elas
     * serão outras.
     *
     * Então o atalho não abria uma porta: pintava uma porta na parede. O
     * aluno via "Músicas · 40" na home, clicava, e lia "Esta página não
     * existe". Conferido no navegador antes de mudar isto.
     *
     * O caminho que faltava continua faltando, e agora de um jeito honesto:
     * enquanto não houver música para quem estuda português, não há atalho.
     */
    const semTrilhas = grade({ modules: PT, temTrilhas: false })
    expect(semTrilhas.map(a => a.id)).not.toContain('musicas')
  })

  it('e oferece, sim, a quem estuda inglês', () => {
    expect(grade().map(a => a.id)).toContain('musicas')
  })

  it('leva a Conversa e o Praticar para a superfície', () => {
    // Antes só existiam um nível mais fundo, dentro de um módulo.
    const ids = grade().map(a => a.id)
    expect(ids).toContain('conversa')
    expect(ids).toContain('praticar')
  })

  it('só mostra a trilha onde ela existe', () => {
    expect(grade({ temTrilhas: true }).map(a => a.id)).toContain('trilha')
    expect(grade({ temTrilhas: false }).map(a => a.id)).not.toContain('trilha')
  })

  it('acende no máximo um quadrado, e só quando há o que revisar', () => {
    // Se dois acendem, acender para de querer dizer alguma coisa.
    expect(grade({ paraRevisar: 0 }).filter(a => a.destaque)).toHaveLength(0)
    expect(grade({ paraRevisar: null }).filter(a => a.destaque)).toHaveLength(0)

    const comFila = grade({ paraRevisar: 12 })
    const acesos = comFila.filter(a => a.destaque)
    expect(acesos).toHaveLength(1)
    expect(acesos[0].id).toBe('revisar')
    expect(acesos[0].sub).toContain('12')
  })

  it('não repete destino nem identificador', () => {
    const lista = grade()
    expect(new Set(lista.map(a => a.id)).size).toBe(lista.length)
    expect(new Set(lista.map(a => a.href)).size).toBe(lista.length)
  })

  it('mantém todo mundo dentro do portal deste aluno', () => {
    for (const a of grade()) {
      expect(a.href.startsWith('/learn/aluno1/'), a.id).toBe(true)
    }
  })

  it('não deixa quadrado sem texto', () => {
    for (const a of grade()) {
      expect(a.titulo.trim().length, a.id).toBeGreaterThan(0)
      expect(a.sub.trim().length, a.id).toBeGreaterThan(0)
    }
  })
})

describe('a unidade para onde o painel aponta', () => {
  it('aponta para a primeira quando nada foi feito', () => {
    const p = proximaUnidade(EN, new Set())
    expect(p?.moduloId).toBe(EN[0].id)
    expect(p?.unidadeIndice).toBe(0)
  })

  it('pula o que já foi feito', () => {
    const feitas = new Set([chaveDaUnidade(EN[0].id, 0), chaveDaUnidade(EN[0].id, 1)])
    expect(proximaUnidade(EN, feitas)?.unidadeIndice).toBe(2)
  })

  it('devolve a última, e não nada, para quem terminou tudo', () => {
    // O botão "Praticar" tem de continuar levando a algum lugar depois que a
    // pessoa fecha o curso.
    const todas = new Set(EN.flatMap(m => m.units.map((_, i) => chaveDaUnidade(m.id, i))))
    const p = proximaUnidade(EN, todas)
    const ultimo = EN[EN.length - 1]
    expect(p?.moduloId).toBe(ultimo.id)
    expect(p?.unidadeIndice).toBe(ultimo.units.length - 1)
  })
})

describe('a conversa nunca aponta para uma porta fechada', () => {
  // Esta é a razão de proximaConversa existir separada. buildRoleplay devolve
  // null para unidade sem diálogo de três falas, e a página chama notFound().
  // Um botão quadrado grande que cai em 404 é pior do que botão nenhum.
  for (const [nome, mods] of [['inglês', EN], ['português', PT]] as const) {
    it(`escolhe só unidade com conversa — ${nome}`, () => {
      expect(proximaConversa(mods, new Set())?.temConversa).toBe(true)

      // E continua assim conforme o aluno avança: varre o curso inteiro.
      const feitas = new Set<string>()
      for (const m of mods) {
        for (let i = 0; i < m.units.length; i++) {
          const c = proximaConversa(mods, feitas)
          if (c) expect(c.temConversa, `${m.id}-${i}`).toBe(true)
          feitas.add(chaveDaUnidade(m.id, i))
        }
      }
    })

    it(`o atalho da conversa some se o curso não tiver nenhuma — ${nome}`, () => {
      const semDialogo = mods.map(m => ({ ...m, units: m.units.map(u => ({ ...u, temConversa: false })) }))
      const ids = grade({ modules: semDialogo, temTrilhas: false }).map(a => a.id)
      expect(ids).not.toContain('conversa')
    })
  }
})

describe('as frases dos atalhos existem nos dois idiomas', () => {
  for (const lang of ['pt-BR', 'en-US']) {
    it(`sem buraco em ${lang}`, () => {
      const s = uiStrings(lang)
      for (const a of grade({ t: s })) {
        expect(a.titulo, a.id).not.toMatch(/undefined/)
        expect(a.sub, a.id).not.toMatch(/undefined/)
      }
    })
  }
})
