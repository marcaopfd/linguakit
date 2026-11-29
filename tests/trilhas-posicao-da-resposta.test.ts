import { describe, expect, it } from 'vitest'
import { TRILHAS } from '@/lib/trilhas'
import { girarPratica } from '@/lib/drill'

/**
 * Onde a resposta certa cai NA TELA, nos exercícios das trilhas.
 *
 * O conteúdo pago foi escrito item por item, e a resposta certa acabou quase
 * sempre no mesmo lugar: medido no fonte, índice 0 em 75 dos 85 itens de
 * múltipla escolha. Quem clicasse sempre na primeira alternativa acertaria
 * 88% — nas trilhas, que são justamente o que se cobra.
 *
 * `girarPratica()` desfaz isso na hora de desenhar. Este teste existe porque
 * essa garantia é invisível: o fonte continua enviesado de propósito (quem
 * escreve uma lição nova põe a resposta onde quiser), e a única forma de
 * saber que o giro continua ligado é medir a saída dele.
 *
 * Se alguém desligar `girarPratica` da tela, o fonte não muda e nenhum outro
 * teste reclama. Este reclama.
 */

type Medida = { total: number; porPosicao: Map<number, number> }

function medirNaTela(): Medida {
  const porPosicao = new Map<number, number>()
  let total = 0

  for (const trilha of TRILHAS) {
    for (const modulo of trilha.modulos ?? []) {
      for (const licao of modulo.licoes ?? []) {
        for (const bloco of licao.blocos ?? []) {
          if (bloco.tipo !== 'pratica') continue
          for (const item of girarPratica(bloco.itens, licao.id)) {
            if (!item.options || item.answerIndex === undefined) continue
            total++
            porPosicao.set(item.answerIndex, (porPosicao.get(item.answerIndex) ?? 0) + 1)
          }
        }
      }
    }
  }

  return { total, porPosicao }
}

describe('a posição da resposta nos exercícios das trilhas', () => {
  const { total, porPosicao } = medirNaTela()

  it('tem exercícios para medir', () => {
    // Se a varredura parar de achar itens — porque a forma dos dados mudou —,
    // os testes abaixo passariam vazios e não guardariam mais nada.
    expect(total).toBeGreaterThan(50)
  })

  it('não deixa ninguém gabaritar chutando sempre a mesma posição', () => {
    // No fonte, a primeira posição dava 88%. Com quatro alternativas o acaso
    // dá 25%; 45% é folga para blocos curtos sem ser folga para o vício.
    for (const [pos, n] of porPosicao) {
      const taxa = n / total
      expect(taxa, `posição ${pos + 1}: ${n} de ${total}`).toBeLessThan(0.45)
    }
  })

  it('não deixa exercício de cara ou coroa no conteúdo pago', () => {
    // Nove itens tinham só duas alternativas — todos do tipo "Qual é mais
    // educado", grosseiro contra educado. Giro nenhum conserta duas
    // alternativas: o chute acerta metade, e as trilhas são o que se cobra.
    for (const trilha of TRILHAS) {
      for (const modulo of trilha.modulos ?? []) {
        for (const licao of modulo.licoes ?? []) {
          for (const bloco of licao.blocos ?? []) {
            if (bloco.tipo !== 'pratica') continue
            for (const item of bloco.itens) {
              if (!item.options) continue
              expect(item.options.length, `${licao.id} / ${item.key}`).toBeGreaterThanOrEqual(3)
            }
          }
        }
      }
    }
  })

  it('usa todas as posições, e não só as duas primeiras', () => {
    // No fonte a resposta nunca caía na terceira nem na quarta.
    expect(porPosicao.has(2), 'nenhuma resposta na terceira posição').toBe(true)
    expect(porPosicao.has(3), 'nenhuma resposta na quarta posição').toBe(true)
  })

  it('mantém a resposta certa apontando para o texto certo', () => {
    // O giro troca a ordem E o índice. Se os dois saírem de sincronia, o
    // aluno clica na frase certa e o app diz que errou — que é um jeito de
    // quebrar pior do que não girar.
    for (const trilha of TRILHAS) {
      for (const modulo of trilha.modulos ?? []) {
        for (const licao of modulo.licoes ?? []) {
          for (const bloco of licao.blocos ?? []) {
            if (bloco.tipo !== 'pratica') continue
            const girados = girarPratica(bloco.itens, licao.id)
            bloco.itens.forEach((antes, i) => {
              if (!antes.options || antes.answerIndex === undefined) return
              const depois = girados[i]
              expect(depois.options![depois.answerIndex!], `${licao.id} / ${antes.key}`)
                .toBe(antes.options[antes.answerIndex])
            })
          }
        }
      }
    }
  })
})
