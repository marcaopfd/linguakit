import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { buildDrill } from '@/lib/drill'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { TRILHAS } from '@/lib/trilhas'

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

  it('as trilhas também não mandam cartão que se responde sozinho', () => {
    /**
     * A mesma rede, agora no conteúdo pago — e ela não existia aqui.
     *
     * As trilhas gravam `recall ?? (question || instruction)`, com o recuo
     * para a instrução que o curso A1–C2 não tem. Esse recuo é o que
     * salvava os 113 itens sem enunciado escrito: "Monte a frase que salva
     * qualquer conversa" é um cartão legível. Por isso a busca por cartão em
     * branco não acha nada aqui, e não é por sorte.
     *
     * O que ele NÃO salvava era o ditado. Os 38 "Ouça e escreva" tinham a
     * resposta em inglês dentro de `question` — ela fica escondida na tela,
     * onde só aparece o botão de tocar, mas o flashcard imprime `question`:
     * o cartão mostrava "It's a serious allergy." e depois revelava
     * "Its a serious allergy". Todo ditado da trilha, sem exceção.
     *
     * A comparação aqui ignora pontuação de propósito: o ditado é julgado
     * com `compare: 'loose'`, então "Cheers!" e "Cheers" são a MESMA coisa
     * para o produto, e um cartão que mostra um e revela o outro se responde
     * sozinho mesmo parecendo diferente. Foi exatamente assim que `v31-5`
     * ("What time is check-out?" contra "What time is check out") escapou da
     * primeira medição que eu fiz.
     */
    const igual = (a: string) => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    const mudos: string[] = []
    const entregues: string[] = []
    for (const t of TRILHAS)
      for (const m of t.modulos) for (const l of m.licoes) for (const b of l.blocos) {
        if (b.tipo !== 'pratica') continue
        for (const item of b.itens) {
          const cartao = (item.recall ?? (item.question || item.instruction)).trim()
          if (!cartao) mudos.push(`${l.id}/${item.key} (${item.type})`)
          else if (igual(cartao) === igual(item.expected)) {
            entregues.push(`${l.id}/${item.key}: "${cartao}" → "${item.expected}"`)
          }
        }
      }
    expect(mudos, `${mudos.length} cartões sem enunciado nas trilhas`).toEqual([])
    expect(entregues.slice(0, 20), `${entregues.length} cartões que se respondem sozinhos`).toEqual([])
  })

  it('o ditado da trilha pergunta em português, porque em inglês seria a resposta', () => {
    // A regra positiva, para o próximo item escrito à mão não repetir o
    // defeito: se o áudio É a pergunta, o enunciado da revisão tem de ser
    // outra coisa que não a frase em inglês que se pede.
    const sem: string[] = []
    for (const t of TRILHAS)
      for (const m of t.modulos) for (const l of m.licoes) for (const b of l.blocos) {
        if (b.tipo !== 'pratica') continue
        for (const item of b.itens) {
          if (!item.audio?.isQuestion || item.options) continue
          if (!item.recall?.trim()) sem.push(`${l.id}/${item.key}`)
        }
      }
    expect(sem, `${sem.length} ditados sem enunciado próprio para a revisão`).toEqual([])
  })

  it('combinar os pares nunca é gravado como erro — e é só por isso que "pares" não aparece', () => {
    /**
     * UMA ARMADILHA ARMADA, não um defeito de hoje.
     *
     * Os 35 itens de combinar os pares têm `expected: 'pares'` — a palavra,
     * literalmente. Se um deles fosse gravado como errado, a tela diria
     * "Resposta certa: pares" e o flashcard da revisão revelaria "pares".
     *
     * Hoje isso não acontece, e não por cuidado com o texto: o widget só
     * registra o par quando ele está CERTO, então `casados.length ===
     * pares.length` só é verdade com tudo certo, e o item sempre vai para o
     * banco como acerto. Errar não custa nada e não deixa rastro.
     *
     * Quem um dia resolver que um clique errado deve contar — e é uma
     * decisão defensável, porque hoje esses 35 itens são ponto de graça na
     * conta de acertos — vai ter de dar a esses itens uma resposta legível
     * ANTES de mexer no julgamento. Este teste é o bilhete preso nesse fio.
     */
    const tela = readFileSync(
      join(__dirname, '..', 'app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/view.tsx'),
      'utf8',
    )
    // O acerto dos pares não passa por `expected`: é a contagem dos casados.
    expect(tela).toContain("const certo = item.kind === 'pares'\n    ? casados.length === pares.length")
    // E só entra em `casados` o par certo.
    expect(tela).toContain('if (certo) setCasados(c => [...c, pegou])')

    const comPares = TRILHAS.flatMap(t => t.modulos).flatMap(m => m.licoes)
      .flatMap(l => l.blocos).flatMap(b => b.tipo === 'pratica' ? b.itens : [])
      .filter(i => i.kind === 'pares')
    expect(comPares.length).toBeGreaterThan(0)
    expect(comPares.every(i => i.expected === 'pares')).toBe(true)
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

describe('a tela de revisão quando não há nada a revisar agora', () => {
  const sem = (src: string) => src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

  const view = sem(readFileSync(
    join(__dirname, '..', 'app/learn/[studentId]/revisar/view.tsx'), 'utf8'))
  const page = sem(readFileSync(
    join(__dirname, '..', 'app/learn/[studentId]/revisar/page.tsx'), 'utf8'))

  it('não diz "concluída" para quem não revisou nada', () => {
    /*
     * Havia uma tela vazia só, "Revisão concluída", e ela parabenizava por
     * um trabalho que ninguém fez. Desde que o teste de nivelamento semeia
     * a fila (app/api/results), essa passou a ser a PRIMEIRA coisa que todo
     * aluno novo lê nesta aba — com dez itens esperando a vez.
     */
    expect(view).toMatch(/const revisou = items\.length > 0/)
    expect(view).toMatch(/revisou \? t\.reviewDone : t\.reviewNothingDue/)
  })

  it('separa "a fila está vazia" de "ainda não venceu"', () => {
    // São coisas diferentes e levam a ações diferentes: uma se resolve
    // estudando, a outra esperando.
    expect(view).toMatch(/total > 0 \? t\.reviewWaiting\(total\) : t\.reviewNothingDueHint/)
  })

  it('a página manda o tamanho da fila, não só o que venceu', () => {
    // Sem o total a tela não tem como distinguir os dois casos acima.
    expect(page).toMatch(/reviewItem\.count\(\{ where: \{ studentId \} \}\)/)
    expect(page).toMatch(/total=\{total\}/)
  })
})
