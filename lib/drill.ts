import type { Exercise, Unit } from './curriculum'
import { generatedActivities } from './activities'
import { girar, girosDoBloco, giroPorChave } from './girar'
import { uiStrings } from './ui-strings'

/**
 * Flattens a unit's exercises into a single list to be answered one at a time.
 *
 * Item keys match the ones the lesson screen uses — "c0-2" for core block 0
 * item 2, "x1-3" for an extra block — so an answer given here and one given in
 * the lesson are the same item to the attempt log and the review queue.
 * Generated activities carry their own prefixes ("gl", "gs", "gd", "go", "gw")
 * and cannot collide with either.
 */
export type DrillItem = {
  key: string
  type: string
  instruction: string
  question: string
  /** Present for multiple choice; absent means the learner types the answer. */
  options?: string[]
  /** The correct answer as the learner should see it. */
  expected: string
  answerIndex?: number

  /** What this item sounds like. Every item has some. */
  audio?: {
    text: string
    /** Speak it the moment the item appears. */
    auto?: boolean
    /** The sound IS the question: show a player, not the text. */
    isQuestion?: boolean
    /** It gives the answer away, so only offer it once the answer is out. */
    afterAnswer?: boolean
  }
  /** Let the learner hear each option before choosing. */
  optionsSpeak?: boolean

  /** How the learner answers. Absent means choice or typing, as `options` says. */
  kind?: 'order' | 'pares'
  /** For `kind: 'order'`: the words, already scrambled. */
  tokens?: string[]
  /** For `kind: 'pares'`: o que casa com o quê, já embaralhado na tela. */
  pares?: { a: string; b: string }[]

  /** Loose judging ignores accents and punctuation. Default is exact. */
  compare?: 'exact' | 'loose'

  /** Outras respostas igualmente certas. Ver `conferirTexto`. */
  tambemAceita?: readonly string[]

  /**
   * The reason, shown only once the answer is in. An explanation printed above
   * the question can name the wrong option and answer it for the learner.
   */
  why?: string

  /**
   * How the item has to read when it comes back OUT of context — in the
   * review queue and in "your mistakes".
   *
   * On screen some items need no written question: word order shows chips,
   * "which one is right" shows the options, dictation is the audio. But a
   * missed item is copied into `ReviewItem`, and `/learn/<id>/revisar` is a
   * flashcard that prints `question` and then `expected`. With an empty
   * question the learner met a blank card followed by an answer — and those
   * are the production items, the ones most often missed.
   *
   * Falls back to `question`, so authored items need nothing.
   */
  recall?: string

  /** Difficulty step, used to order the unit from recognition to production. */
  stage?: number
}

/**
 * O ENUNCIADO QUE VAI PARA O BANCO quando o item é errado.
 *
 * Isto estava escrito duas vezes, nas duas telas de prática, e com recuos
 * diferentes — e nas duas faltava a mesma coisa.
 *
 * No "monte a frase" a pergunta SÃO as fichas: na tela elas estão ali, e por
 * isso `question` é vazio. As atividades geradas já tratavam disso sozinhas
 * (ver `recall` em activities.ts, que escreve as fichas separadas por "·"),
 * mas os trinta itens de `order` escritos à mão nas trilhas não: o cartão
 * caía na instrução ("Diga o sintoma e desde quando.") e a pessoa, na fila
 * de revisão, tinha de produzir a frase inteira do nada. Na tela ela recebeu
 * dez palavras para ordenar; na revisão, nenhuma. Não é o mesmo exercício, e
 * é julgado contra uma frase exata.
 *
 * Agora as fichas entram, e entram aqui, para que o próximo item escrito à
 * mão não precise lembrar.
 */
export function enunciadoDaRevisao(item: Pick<DrillItem, 'question' | 'instruction' | 'recall' | 'kind' | 'tokens'>): string {
  const base = (item.recall ?? (item.question || item.instruction)).trim()
  if (item.kind !== 'order' || !item.tokens?.length) return base
  const fichas = item.tokens.join(' · ')
  // Já tem as fichas dentro (as atividades geradas escrevem assim): não
  // repete. A comparação é pelo texto das fichas, não pelo rótulo.
  return base.includes(fichas) ? base : `${base} — ${fichas}`
}

/**
 * The spoken form of an authored exercise.
 *
 * In both courses the answer is always in the language being taught, so it is
 * always safe to read out. Better still, an exercise with a gap becomes a whole
 * sentence once the answer is dropped in — "Eu ___ Sarah." read as "Eu sou
 * Sarah." — which is worth far more to the ear than the bare word.
 *
 * ONE gap, though. This used to be a global replace, so "Se eu ___ rico, ___ o
 * mundo." with the answer "fosse" was read aloud as "Se eu fosse rico, fosse o
 * mundo." — a sentence the course never wrote, in the voice the learner is
 * copying. Filling only the first gap is no better: it leaves a hole mid-
 * sentence that the voice reads as silence or as the underscores themselves.
 *
 * With two gaps there is no way to know which answer belongs where, because
 * `expected` is one string. So the audio reads the answer alone. Less useful
 * than a whole sentence, and true, which is the trade to make when the
 * alternative is pronouncing something wrong at someone learning to speak.
 */
export function spokenAnswer(question: string, expected: string): string {
  const lacunas = question.match(/_{2,}/g)
  return lacunas?.length === 1 ? question.replace(/_{2,}/, expected) : expected
}

/** Recognition first, then production: where each authored type belongs. */
function stageFor(type: string): number {
  const name = type.toLowerCase()
  if (name.includes('multiple choice')) return 2
  if (name.includes('translation')) return 8
  return 5 // fill in the blank, and anything added later
}

/**
 * The authored exercises name themselves in English in both courses — the
 * units were written that way — so a Brazilian met "FILL IN THE BLANK" above
 * an instruction in Portuguese. There are only three kinds, and the learner
 * should read all three in their own language.
 */
function labelFor(type: string, t: ReturnType<typeof uiStrings>): string {
  const name = type.toLowerCase()
  if (name.includes('fill in the blank')) return t.exFill
  if (name.includes('multiple choice')) return t.exChoice
  if (name.includes('translation')) return t.exTranslate
  return type
}

function fromBlocks(
  blocks: Exercise[],
  prefix: 'c' | 'x',
  t?: ReturnType<typeof uiStrings>,
): DrillItem[] {
  return blocks.flatMap((block, bi) => {
    const giros = girosDoBloco(block.items.map((item, ii) => ({
      chave: `${prefix}${bi}-${ii}-${item.q}`,
      total: Array.isArray(item.opts) ? item.opts.length : 0,
      certa: typeof item.ans === 'number' ? item.ans : 0,
    })))

    return block.items.map((item, ii) => {
      const multipleChoice = Array.isArray(item.opts) && typeof item.ans === 'number'
      const expected = multipleChoice
        ? (item.opts as string[])[item.ans as number]
        : String(item.ans)

      /**
       * As alternativas giram antes de chegar à tela.
       *
       * Escritas como estão no currículo, a resposta certa do curso de inglês
       * caía na quarta alternativa em 6% dos itens, e vinte blocos inteiros
       * tinham as cinco respostas no mesmo índice — em `a1/u1 ex[1]`, todas na
       * primeira. `lib/girar.ts` conta o resto.
       *
       * `expected` continua sendo o TEXTO da resposta, então o registro de
       * tentativas e a fila de revisão não enxergam o giro. O que muda é
       * `answerIndex`, que passa a apontar para a posição nova.
       */
      const chave = `${prefix}${bi}-${ii}`
      const tela = multipleChoice ? girar(item.opts as string[], giros[ii]) : null

      return {
        key: chave,
        type: t ? labelFor(block.type, t) : block.type,
        instruction: block.instruction,
        question: item.q,
        options: tela ? tela.map(o => o.item) : undefined,
        answerIndex: tela ? tela.findIndex(o => o.original === item.ans) : undefined,
        expected,
        tambemAceita: item.tambemAceita,
        audio: { text: spokenAnswer(item.q, expected), afterAnswer: true },
        stage: stageFor(block.type),
      }
    })
  })
}

/**
 * Gira as alternativas de um bloco de prática já escrito.
 *
 * Usado onde os itens vêm prontos do conteúdo em vez de serem montados
 * aqui — as lições de trilha, cujos 85 itens foram escritos com a resposta
 * certa no índice 0 em 75 deles, e nunca no 2 nem no 3. O bloco gira junto
 * (`girosDoBloco`), então a certa não se repete de posição dentro da mesma
 * tela de prática. `expected` é texto e não muda, então o registro de
 * tentativas e a fila de revisão não enxergam o giro. Ver lib/girar.ts.
 */
export function girarPratica(itens: readonly DrillItem[], licaoId: string): DrillItem[] {
  const giros = girosDoBloco(itens.map(item => ({
    chave: `${licaoId}-${item.key}-${item.question}`,
    total: item.options?.length ?? 0,
    certa: item.answerIndex ?? 0,
  })))

  return itens.map((item, i) => {
    if (!item.options || item.answerIndex === undefined) return item
    const naTela = girar(item.options, giros[i])
    return {
      ...item,
      options: naTela.map(o => o.item),
      answerIndex: naTela.findIndex(o => o.original === item.answerIndex),
    }
  })
}

/**
 * A unit's practice, in one list, ordered as a climb: hear and recognise, then
 * choose, then assemble, then write it unaided.
 *
 * Without `opts` only the authored exercises come back, which is what the tests
 * and any caller that just wants the written material use.
 */
export function buildDrill(
  unit: Unit,
  opts?: { lang: string; seed: string },
): DrillItem[] {
  const t = opts ? uiStrings(opts.lang) : undefined
  const authored = [
    ...fromBlocks(unit.exercises ?? [], 'c', t),
    ...fromBlocks(unit.extraExercises ?? [], 'x', t),
  ]

  // `authored` vai junto: sem isso o gerador reescreve, no mesmo formato, uma
  // frase que a unidade já pede à mão. O filtro está no fim de
  // `generatedActivities`, em lib/activities.ts.
  const generated = opts ? generatedActivities(unit, opts.lang, opts.seed, authored) : []

  // Stable: items of equal stage keep the order they were built in.
  const climbing = [...authored, ...generated]
    .map((item, i) => ({ item, i }))
    .sort((a, b) => (a.item.stage ?? 5) - (b.item.stage ?? 5) || a.i - b.i)
    .map(({ item }) => item)

  return dealIntoRounds(climbing)
}

/**
 * Spreads the climb across the rounds instead of stacking it.
 *
 * Sorted by stage and left there, the first round of a unit was every
 * listening question it had and the last was every written answer — so a
 * learner with ten minutes got one corner of the unit and could reasonably
 * conclude the whole course was multiple-choice listening. Dealt out round by
 * round, each round still climbs from recognising to writing, and each one has
 * some of everything in it.
 *
 * The buckets are sized by `roundBounds`, so the dealt order lines up exactly
 * with the slices the practice screen takes.
 */
function dealIntoRounds(items: DrillItem[]): DrillItem[] {
  const rounds = roundCount(items.length)
  if (rounds < 2) return items

  const room = Array.from({ length: rounds }, (_, r) => {
    const { start, end } = roundBounds(r, items.length)
    return end - start
  })
  const buckets: DrillItem[][] = room.map(() => [])

  let at = 0
  for (const item of items) {
    let looked = 0
    while (buckets[at].length >= room[at] && looked++ < rounds) at = (at + 1) % rounds
    buckets[at].push(item)
    at = (at + 1) % rounds
  }
  return buckets.flat()
}

/**
 * Drops punctuation and case. What is never the point of the exercise: the
 * full stop at the end of a translation, the quotes, the double space.
 */
/**
 * As contrações do inglês, abertas ANTES de o apóstrofo cair.
 *
 * A ordem importa e é a razão de esta lista existir em vez de uma troca
 * simples: se o apóstrofo saísse primeiro, "we're" viraria "were" — que é uma
 * palavra de verdade, no passado — e abrir "were" para "we are" estragaria
 * toda frase no passado. Abrindo com o apóstrofo ainda na mão, "we're" vira
 * "we are" e "were" fica quieto.
 *
 * Ambiguidade não atrapalha: "he's" pode ser "he is" ou "he has", mas os dois
 * lados da comparação passam pela mesma régua, então o par continua casando.
 */
const CONTRACOES: [RegExp, string][] = [
  [/\bcannot\b/g, 'can not'],
  [/\b(i|you|he|she|it|we|they|that|this|there|here|what|where|who|how|when|why)['’]re\b/g, '$1 are'],
  [/\bi['’]m\b/g, 'i am'],
  [/\b(he|she|it|that|this|there|here|what|where|who|how|when|why|let)['’]s\b/g, '$1 is'],
  [/\b(i|you|we|they)['’]ve\b/g, '$1 have'],
  [/\b(i|you|he|she|it|we|they|that|there)['’]ll\b/g, '$1 will'],
  [/\b(i|you|he|she|it|we|they)['’]d\b/g, '$1 would'],
  [/\bwon['’]t\b/g, 'will not'],
  [/\bcan['’]t\b/g, 'can not'],
  [/\bshan['’]t\b/g, 'shall not'],
  [/\b(do|does|did|is|are|was|were|have|has|had|could|would|should|must|might|need|ought)n['’]t\b/g, '$1 not'],
]

/** Abre as contrações de um texto já em minúsculas. */
function abrirContracoes(texto: string): string {
  let fora = texto
  for (const [de, para] of CONTRACOES) fora = fora.replace(de, para)
  // "let's" vira "let is" na regra acima; o certo é "let us".
  return fora.replace(/\blet is\b/g, 'let us')
}

function aparar(text: string): string {
  return text
    .toLowerCase()
    /**
     * O APÓSTROFO SAI, não vira espaço.
     *
     * Era o segundo defeito: ele caía na regra geral de pontuação, que troca
     * por espaço, então "I'm" virava "i m" e "Im" virava "im" — e quem
     * digitasse sem apóstrofo, que é o normal num teclado de celular, era
     * reprovado. Eram 74 respostas digitadas do curso e das trilhas.
     */
    .replace(/['’`´]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Drops the accents too. Used where the point is the ear, not the spelling. */
function loosen(text: string): string {
  return aparar(text.normalize('NFD').replace(/[̀-ͯ]/g, ''))
}

/**
 * O resultado de conferir uma resposta digitada.
 *
 * `sem-acento` existe porque perdoar acento em silêncio ensinaria errado:
 * em português "esta" e "está" são palavras diferentes, como "avo", "avó" e
 * "avô". Mas reprovar quem digita num teclado sem acento também não ensina
 * nada — e são 232 das 583 respostas digitadas do curso. Então vale, e a
 * tela mostra a grafia certa.
 */
export type Conferencia = 'exato' | 'sem-acento' | 'errado'

/**
 * Confere uma resposta digitada contra a esperada e as variantes aceitas.
 *
 * `tambemAceita` é para as respostas que têm mais de uma forma boa — "Eu sou
 * a Maria" e "Eu sou Maria", "nós falamos" e "a gente fala". Sem ela o
 * gabarito tinha de escolher uma e reprovar a outra.
 */
export function conferirTexto(
  given: string,
  expected: string,
  tambemAceita?: readonly string[],
  opcoes: { contracoes?: boolean } = {},
): Conferencia {
  /**
   * `contracoes: false` é para o DITADO, e só para ele.
   *
   * Em tradução e em "escreva em inglês", "I would like a coffee" é inglês
   * correto e recusá-lo é reprovar quem acertou — eram 58 respostas. Mas o
   * ditado pede "escreva o que você ouviu", e ouvir "I'd" e escrever "I
   * would" é exatamente a diferença que o exercício treina. Aceitar as duas
   * ali apagaria o único lugar onde a contração é a matéria.
   *
   * O apóstrofo continua perdoado nos dois casos: digitar "Id" por "I'd" é o
   * teclado, não o ouvido.
   */
  /**
   * AS DUAS FORMAS DE CADA LADO, e não só a aberta — foi o erro que escrevi
   * primeiro. Abrindo só a contração, "I'd like" virava "i would like" e quem
   * digitasse "Id like", sem apóstrofo, deixava de casar: o lado dele não tem
   * apóstrofo nenhum para abrir. Guardando as duas formas, "Id" casa pela
   * fechada e "I would" casa pela aberta.
   */
  const formas = (texto: string, normalizar: (t: string) => string): string[] => {
    const base = texto.toLowerCase()
    const fechada = normalizar(base)
    if (opcoes.contracoes === false) return [fechada]
    const aberta = normalizar(abrirContracoes(base))
    return aberta === fechada ? [fechada] : [fechada, aberta]
  }

  const candidatos = [expected, ...(tambemAceita ?? [])]
  const casa = (normalizar: (t: string) => string) => {
    const meu = new Set(formas(given, normalizar))
    return candidatos.some(c => formas(c, normalizar).some(f => meu.has(f)))
  }

  if (casa(aparar)) return 'exato'
  if (casa(loosen)) return 'sem-acento'
  return 'errado'
}

/** Typed answers forgive case, surrounding space and punctuation. */
export function isCorrect(item: DrillItem, given: string | number | null): boolean {
  if (given === null || given === undefined) return false

  if (item.options) return given === item.answerIndex

  if (typeof given !== 'string') return false

  // `audio.isQuestion` é o ditado: ali o áudio É a pergunta, e a contração
  // que se ouviu é a matéria. Ver `conferirTexto`.
  return conferirTexto(given, item.expected, item.tambemAceita, {
    contracoes: !item.audio?.isQuestion,
  }) !== 'errado'
}

/**
 * How many questions a learner answers before being let off the hook.
 *
 * A unit holds between thirty and forty items once the generated activities are
 * counted, which is too long to face as one block. Because the list is ordered
 * by difficulty, cutting it into rounds also means each round is harder than
 * the one before: the first is nearly all listening, the last is writing
 * unaided.
 */
export const ROUND_SIZE = 12

/**
 * How many rounds to split a list of this length into — never none, and never
 * so many that the last one is a stub. Rounding rather than dividing up is what
 * avoids a final round of two questions: 42 items become four rounds of ten or
 * eleven, not three of twelve and one of six.
 */
export function roundCount(total: number, size = ROUND_SIZE): number {
  return Math.max(1, Math.round(total / size))
}

/** Where a round starts and ends, spreading any remainder across the rounds. */
export function roundBounds(
  round: number,
  total: number,
  size = ROUND_SIZE,
): { start: number; end: number } {
  const n = roundCount(total, size)
  const at = Math.min(Math.max(round, 0), n - 1)
  return {
    start: Math.floor((at * total) / n),
    end: Math.floor(((at + 1) * total) / n),
  }
}

/** The round a given item index falls in. */
export function roundOf(index: number, total: number, size = ROUND_SIZE): number {
  const n = roundCount(total, size)
  for (let r = 0; r < n; r++) {
    if (index < Math.floor(((r + 1) * total) / n)) return r
  }
  return n - 1
}

/** Where the learner goes after finishing a unit. Null when the module ends. */
export function nextUnitIndex(current: number, unitCount: number): number | null {
  const next = current + 1
  return next < unitCount ? next : null
}
