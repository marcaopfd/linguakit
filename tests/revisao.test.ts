import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { buildDrill } from '@/lib/drill'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'

/**
 * Nenhum item vira um flashcard impossível.
 *
 * Errar um item o copia para `ReviewItem`, e `/learn/<id>/revisar` é um
 * flashcard: imprime `question`, o aluno tenta lembrar, revela `expected`.
 * Dois defeitos reais quebravam isso, e os dois só apareciam um dia depois
 * do erro, que é quando a caixa 1 vence:
 *
 *  - "montar a frase" e "qual está certo" são gerados com `question: ''`,
 *    porque na tela a pergunta são as fichas ou as opções. O cartão saía EM
 *    BRANCO, e são justamente os itens de produção, os mais errados;
 *  - o ditado tinha `question` e `expected` iguais — o cartão mostrava a
 *    resposta e depois a revelava;
 *  - e doze itens do currículo de inglês perguntavam só "Which is correct?".
 *
 * O conserto é o campo `recall` em `DrillItem`: o enunciado para quando o
 * item volta fora de contexto. As telas que gravam a tentativa mandam
 * `recall ?? question`.
 */

const CURSOS = [['pt', MODULES, 'pt-BR'], ['en', EN_MODULES, 'en-US']] as const

/** O que o flashcard vai imprimir — a mesma conta que as telas fazem. */
const enunciado = (i: { recall?: string; question: string }) => (i.recall ?? i.question).trim()

describe('o que vai para a fila de revisão', () => {
  it('nunca manda um cartão sem enunciado', () => {
    const mudos: string[] = []
    for (const [curso, mods, lang] of CURSOS)
      for (const m of mods) for (const [ui, u] of m.units.entries())
        for (const item of buildDrill(u, { lang, seed: `${m.id}-${ui}` }))
          if (!enunciado(item)) mudos.push(`${curso}/${m.id}/u${ui + 1}/${item.key} (${item.type})`)
    expect(mudos.slice(0, 20), `${mudos.length} itens sem enunciado`).toEqual([])
  })

  it('nunca manda um cartão que já mostra a resposta', () => {
    const entregues: string[] = []
    for (const [curso, mods, lang] of CURSOS)
      for (const m of mods) for (const [ui, u] of m.units.entries())
        for (const item of buildDrill(u, { lang, seed: `${m.id}-${ui}` }))
          if (enunciado(item).toLowerCase() === item.expected.trim().toLowerCase())
            entregues.push(`${curso}/${m.id}/u${ui + 1}/${item.key}: "${enunciado(item)}"`)
    expect(entregues.slice(0, 20), `${entregues.length} cartões que se respondem sozinhos`).toEqual([])
  })

  it('não deixa enunciado que não diz nada', () => {
    // "Which is correct?" é legível na tela, onde as opções estão embaixo.
    // Sozinho num flashcard, não dá para responder.
    //
    // A primeira versão desta rede listava as redações uma a uma, e por isso
    // deixou passar nove itens que diziam "Which SENTENCE is correct?" — a
    // irmã da frase que ela pegava. Agora a forma é descrita: qualquer
    // pergunta que só diga "qual (coisa) está certa/correta", com ou sem
    // substantivo no meio, sem dizer QUAL coisa. É o formato que não dá para
    // responder fora de contexto, e não uma lista de frases conhecidas.
    const vagos = new RegExp(
      '^(' +
        'which (one |sentence |option |answer |word |form |phrase )?is correct' +
        '|choose the correct( sentence| option| answer| word| form| phrase)?' +
        '|select the correct( sentence| option| answer| word| form| phrase)?' +
        '|what is correct' +
        '|qual (frase |opção |resposta |palavra |forma )?(está|é) corret[ao]' +
        '|escolha a (frase|opção|resposta|palavra|forma) corret[ao]' +
      ')[?:.]*$',
      'i',
    )
    const achados: string[] = []
    for (const [curso, mods, lang] of CURSOS)
      for (const m of mods) for (const [ui, u] of m.units.entries())
        for (const item of buildDrill(u, { lang, seed: `${m.id}-${ui}` }))
          if (vagos.test(enunciado(item)))
            achados.push(`${curso}/${m.id}/u${ui + 1}/${item.key}: "${enunciado(item)}"`)
    expect(achados, `\n${achados.join('\n')}\n`).toEqual([])
  })

  it('as telas gravam o enunciado da revisão, e não o da tela', () => {
    const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')
    expect(ler('app/learn/[studentId]/praticar/[mod]/[unit]/view.tsx'))
      .toContain('item.recall ?? item.question')
    expect(ler('app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/view.tsx'))
      .toContain('item.recall ??')
  })

  it('a tela de revisão aguenta as linhas antigas, que vieram vazias', () => {
    // Nenhum deploy conserta o que já está gravado no banco.
    expect(readFileSync(join(__dirname, '..', 'app/learn/[studentId]/revisar/view.tsx'), 'utf8'))
      .toContain('t.reviewNoQuestion')
  })
})
