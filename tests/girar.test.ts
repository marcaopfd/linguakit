import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { girar, giroPorChave } from '@/lib/girar'
import { buildDrill, girarPratica, type DrillItem } from '@/lib/drill'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { MUSICAS, opcoesDaMusica } from '@/lib/musicas'
import { TRILHAS } from '@/lib/trilhas'

/**
 * Onde a alternativa certa cai na tela.
 *
 * O defeito que isto guarda foi medido, não imaginado. Antes do giro:
 *
 *   - as 80 perguntas das 40 músicas tinham a resposta no índice 0. Todas as
 *     80. Clicar sempre na primeira dava 100% — numa seção paga;
 *   - as trilhas, índice 0 em 75 dos 85 itens de prática, nunca 2 nem 3;
 *   - no currículo de inglês a quarta alternativa era a certa em 6% dos
 *     itens, e 16 blocos tinham as cinco respostas no mesmo índice;
 *   - o teste de nivelamento devolvia C2 para quem clicasse sempre na
 *     segunda opção (isso está em tests/placement-test.test.ts).
 *
 * Não é só "dá para colar": contamina a porcentagem de acerto, os pontos
 * fracos que o professor lê e a fila de revisão, que só enfileira o errado.
 */

/**
 * Quanto a posição mais usada pode concentrar antes de ser viés de novo.
 *
 * Não aperte sem pensar: as perguntas das músicas têm TRÊS alternativas, e
 * com três o piso é 33%. Depois do giro as medidas são 32% (currículo pt),
 * 27% (en), 34% (músicas, no piso) e 29% (trilhas).
 */
const TETO = 0.4

function distribuicao(posicoes: number[]): { hist: number[]; maior: number } {
  const hist: number[] = []
  for (const p of posicoes) hist[p] = (hist[p] ?? 0) + 1
  for (let i = 0; i < hist.length; i++) hist[i] ??= 0
  return { hist, maior: Math.max(...hist) / posicoes.length }
}

describe('girar', () => {
  it('devolve os mesmos itens, só em outra ordem', () => {
    const opcoes = ['a', 'b', 'c', 'd']
    for (let g = 0; g < 8; g++) {
      const fora = girar(opcoes, g)
      expect(fora.map(o => o.item).sort()).toEqual([...opcoes].sort())
      expect(new Set(fora.map(o => o.original)).size).toBe(4)
      // O índice de origem tem que apontar para o texto mostrado: trocá-los
      // corrigiria a alternativa errada sem nenhum sintoma na tela.
      for (const o of fora) expect(opcoes[o.original]).toBe(o.item)
    }
  })

  it('é rotação, e não sorteio — a ordem relativa fica', () => {
    // Importa nos itens cujas alternativas são uma sequência ("dois / três /
    // quatro"): embaralhadas, a lista parece defeito.
    expect(girar(['a', 'b', 'c', 'd'], 1).map(o => o.item)).toEqual(['b', 'c', 'd', 'a'])
    expect(girar(['a', 'b', 'c', 'd'], 3).map(o => o.item)).toEqual(['d', 'a', 'b', 'c'])
  })

  it('aguenta lista vazia, de um item e giro negativo', () => {
    expect(girar([], 3)).toEqual([])
    expect(girar(['só'], 7).map(o => o.item)).toEqual(['só'])
    expect(girar(['a', 'b', 'c'], -1).map(o => o.item)).toEqual(['c', 'a', 'b'])
    expect(giroPorChave('qualquer', 0)).toBe(0)
  })

  it('gira igual nas duas visitas', () => {
    // A pessoa volta uma tela, responde de novo na prática o que respondeu na
    // lição. Se o giro mudasse, ela encontraria a resposta em outro lugar.
    expect(giroPorChave('licao-1-v21-2', 4)).toBe(giroPorChave('licao-1-v21-2', 4))
    expect(girar(['a', 'b', 'c'], giroPorChave('x', 3)))
      .toEqual(girar(['a', 'b', 'c'], giroPorChave('x', 3)))
  })
})

describe('o currículo que chega à tela', () => {
  const CURSOS = [['pt', MODULES], ['en', EN_MODULES]] as const

  it('não desencontra a resposta do texto dela', () => {
    // A garantia que todo o resto depende: girar as alternativas não pode
    // mover o gabarito. `expected` é texto e viaja para o registro de
    // tentativas e para a revisão; `answerIndex` é posição e muda.
    for (const [curso, mods] of CURSOS) {
      for (const m of mods) for (const [ui, u] of m.units.entries()) {
        for (const item of buildDrill(u)) {
          if (!item.options) continue
          const onde = `${curso}/${m.id}/u${ui + 1}/${item.key}`
          expect(item.answerIndex, onde).toBeGreaterThanOrEqual(0)
          expect(item.options[item.answerIndex!], onde).toBe(item.expected)
        }
      }
    }
  })

  it('espalha a certa pelas quatro posições', () => {
    for (const [curso, mods] of CURSOS) {
      const posicoes: number[] = []
      for (const m of mods) for (const u of m.units)
        for (const item of buildDrill(u)) if (item.options) posicoes.push(item.answerIndex!)
      const { hist, maior } = distribuicao(posicoes)
      expect(maior, `${curso}: ${hist.join('/')}`).toBeLessThan(TETO)
    }
  })

  it('não deixa um bloco inteiro com a resposta no mesmo lugar', () => {
    // Eram 20 blocos assim no conteúdo — em `a1/u1 ex[1]` do inglês, as cinco
    // respostas na primeira alternativa. Quem percebia acertava o bloco todo.
    for (const [curso, mods] of CURSOS) {
      for (const m of mods) for (const [ui, u] of m.units.entries()) {
        const porBloco = new Map<string, number[]>()
        const largura = new Map<string, number>()
        for (const item of buildDrill(u)) {
          if (!item.options) continue
          const bloco = item.key.replace(/-\d+$/, '')
          porBloco.set(bloco, [...(porBloco.get(bloco) ?? []), item.answerIndex!])
          largura.set(bloco, item.options.length)
        }
        for (const [bloco, idx] of porBloco) {
          // Blocos de duas alternativas ficam de fora: lá "todas no mesmo
          // lado" é cara-ou-coroa, não viés. (`a1/u3 ex0` do português é um
          // desses, e o conserto dele é de conteúdo: três itens de múltipla
          // escolha com duas opções não medem nada.)
          if (idx.length < 3 || largura.get(bloco)! < 3) continue
          expect(new Set(idx).size, `${curso}/${m.id}/u${ui + 1}/${bloco}`).toBeGreaterThan(1)
        }
      }
    }
  })
})

describe('as músicas', () => {
  it('não desencontra a resposta do texto dela', () => {
    for (const m of MUSICAS) {
      const todas = opcoesDaMusica(m.videoId, m.perguntas ?? [])
      for (const [qi, p] of (m.perguntas ?? []).entries()) {
        const naTela = todas[qi]
        const onde = `${m.artista} — ${m.nome} #${qi}`
        expect(naTela.length, onde).toBe(p.opcoes.length)
        for (const o of naTela) expect(p.opcoes[o.original], onde).toBe(o.item)
        expect(naTela.filter(o => o.original === p.resposta).length, onde).toBe(1)
      }
    }
  })

  it('não põe as duas perguntas da mesma música no mesmo lugar', () => {
    for (const m of MUSICAS) {
      const todas = opcoesDaMusica(m.videoId, m.perguntas ?? [])
      const pos = (m.perguntas ?? []).map((p, i) => todas[i].findIndex(o => o.original === p.resposta))
      if (pos.length < 2) continue
      expect(new Set(pos).size, `${m.artista} — ${m.nome}`).toBe(pos.length)
    }
  })

  it('espalha a certa, em vez de pôr as oitenta na primeira', () => {
    const posicoes: number[] = []
    for (const m of MUSICAS) {
      const todas = opcoesDaMusica(m.videoId, m.perguntas ?? [])
      ;(m.perguntas ?? []).forEach((p, i) =>
        posicoes.push(todas[i].findIndex(o => o.original === p.resposta)))
    }
    const { hist, maior } = distribuicao(posicoes)
    expect(posicoes.length).toBeGreaterThan(50)
    expect(maior, `músicas: ${hist.join('/')}`).toBeLessThan(TETO)
  })
})

describe('a prática das trilhas', () => {
  /** O mesmo giro que a tela da lição aplica. */
  const itensGirados = () => {
    const out: { onde: string; item: DrillItem }[] = []
    for (const t of TRILHAS) for (const mo of t.modulos) for (const l of mo.licoes)
      for (const b of l.blocos) if (b.tipo === 'pratica')
        for (const item of girarPratica(b.itens, l.id))
          out.push({ onde: `${l.id}/${item.key}`, item })
    return out
  }

  it('não desencontra a resposta do texto dela', () => {
    for (const { onde, item } of itensGirados()) {
      if (!item.options) continue
      expect(item.options[item.answerIndex!], onde).toBe(item.expected)
    }
  })

  it('espalha a certa, em vez de pôr 75 de 85 na primeira', () => {
    const posicoes = itensGirados()
      .filter(({ item }) => item.options && item.options.length > 2)
      .map(({ item }) => item.answerIndex!)
    const { hist, maior } = distribuicao(posicoes)
    expect(posicoes.length).toBeGreaterThan(50)
    expect(maior, `trilhas: ${hist.join('/')}`).toBeLessThan(TETO)
  })

  it('deixa em paz o item que não é de escolher', () => {
    // Ditado, ordenar palavras, pares: sem `options`, nada a girar.
    const digitado: DrillItem = { key: 'x', type: 't', instruction: 'i', question: 'q', expected: 'e' }
    expect(girarPratica([digitado], 'licao')[0]).toBe(digitado)
  })
})

describe('as telas giram em vez de desenhar o conteúdo cru', () => {
  // No estilo de route-guards: lê o código em vez de executá-lo, porque o
  // defeito volta por descuido — alguém escreve `.opcoes.map` numa tela nova
  // e o viés reaparece sem quebrar teste nenhum.
  const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

  const TELAS: [string, string, RegExp][] = [
    ['lição do curso', 'components/LessonPageView.tsx', /item\.opts\.map\(/],
    ['música', 'app/learn/[studentId]/musicas/[videoId]/view.tsx', /pergunta\.opcoes\.map\(/],
    ['lição de trilha', 'app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/view.tsx', /pergunta\.opcoes\.map\(/],
  ]

  for (const [nome, caminho, cru] of TELAS) {
    it(`a tela de ${nome} não percorre as alternativas direto do conteúdo`, () => {
      expect(ler(caminho), `${caminho}: passe por girar()/girarItemDePratica()`).not.toMatch(cru)
    })
  }

  it('a prática da trilha gira os itens ao montar as telas', () => {
    expect(ler('app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/view.tsx'))
      .toContain('girarPratica(b.itens')
  })
})
