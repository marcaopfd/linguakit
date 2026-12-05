import { describe, expect, it } from 'vitest'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { conferirTexto } from '@/lib/drill'

/**
 * Exercício com mais de uma resposta certa.
 *
 * ─── O QUE FOI MEDIDO, E O QUE A AUDITORIA ERROU ──────────────────────────
 *
 * Varrendo os 2.132 itens dos dois currículos:
 *
 *   • "I ___ with your opinion." (B1, lacuna, gabarito "agree") — "disagree"
 *     cabe igual. A auditoria tinha razão.
 *   • "I ___ with your plan about the new project." — o MESMO defeito, numa
 *     unidade que a auditoria não citou.
 *   • "Complete the sentence: 'I ___ agree with your suggestion about the
 *     budget.'" com partially/never/always/hardly — as quatro são gramaticais
 *     e nada na frase escolhia. A auditoria tinha razão.
 *   • "I ___ with your opinion." em MÚLTIPLA ESCOLHA (A2) — a auditoria
 *     também apontou, e aqui ela ERROU: as opções são "am agree / agree /
 *     am agreeing / is agree", e só uma é inglês. Não tinha nada para
 *     consertar.
 *   • "I ___ agree — some parts are good." (part/partly/partial/a part) — a
 *     auditoria apontou; "some parts are good" escolhe "partly" sozinho.
 *     Também não tinha defeito.
 *
 * E as duplicadas: a auditoria disse SEIS perguntas repetidas entre unidades.
 * São DOZE, e quase nenhuma é defeito — "A conta, por favor." na A1 e na A2 é
 * repetição espaçada, que é o que se quer. O que importa é outra coisa, que a
 * auditoria não separou: a mesma pergunta com GABARITOS QUE SE CONTRADIZEM.
 * Disso havia um caso, "Eu tenho dois irmãos." → "I have two brothers." numa
 * unidade e "I have got two brothers." na revisão. Quem aprendeu na primeira
 * era reprovado na segunda. (A da revisão já aceitava as duas; a da unidade
 * de família, não.)
 *
 * ─── O QUE DÁ PARA TESTAR, E O QUE NÃO DÁ ─────────────────────────────────
 *
 * Eu tentei escrever o detector geral de "exercício ambíguo" que a auditoria
 * pediu, e ele não existe. Duas tentativas, as duas medidas:
 *
 *   1. "lacuna cuja resposta tem um par conhecido" (is/are, agree/disagree,
 *      always/never…) → 88 itens, dos quais 3 eram defeito. O resto é
 *      gramática: em "She ___ my teacher.", "are" não cabe.
 *   2. "lacuna de palavra aberta, sem dica entre parênteses" → 383 itens de
 *      2.132. A maioria é exercício bom de vocabulário: "Christmas is in
 *      ___." só aceita December.
 *
 * Ambiguidade é semântica, e semântica não se decide lendo a estrutura. O que
 * se decide é o que está AQUI: contradição entre gabaritos, opção repetida,
 * índice fora da lista — e, acima disso, uma régua de julgamento com nome:
 *
 *   QUANDO A PRÓPRIA UNIDADE ENSINOU A OUTRA PALAVRA, O GABARITO TEM DE
 *   ACEITÁ-LA.
 *
 * É a regra de `conferirTexto` em lib/drill.ts aplicada ao conteúdo: aceitar
 * o correto, porque recusá-lo é reprovar quem acertou. A unidade de verbos de
 * ligação ensina feel, look e seem como intercambiáveis diante de adjetivo e
 * depois reprovava quem usasse o outro; a de orações relativas ensina que
 * "which" e "that" valem na restritiva e depois só aceitava "that". Esses
 * conjuntos estão abaixo, um a um, com a correção congelada — o currículo é
 * GERADO, e sem isto uma re-geração traz os defeitos de volta calada.
 */

type Item = { q?: string; ans?: unknown; opts?: string[]; tambemAceita?: string[] }
type Achado = { curso: string; modulo: string; unidade: string; tipo: string; item: Item }

function varrer(mods: typeof EN_MODULES, curso: string): Achado[] {
  const todos: Achado[] = []
  for (const m of mods) {
    for (const u of m.units) {
      const listas = [u.exercises, (u as { extraExercises?: unknown[] }).extraExercises]
      for (const lista of listas) {
        for (const ex of (lista ?? []) as { type?: string; items?: Item[] }[]) {
          for (const item of ex.items ?? []) {
            todos.push({ curso, modulo: m.id, unidade: u.title, tipo: ex.type ?? '?', item })
          }
        }
      }
    }
  }
  return todos
}

const TODOS = [...varrer(EN_MODULES, 'en'), ...varrer(MODULES as never, 'pt')]
const digitadas = TODOS.filter(t => typeof t.item.ans === 'string' && t.item.q)
const escolhas = TODOS.filter(t => Array.isArray(t.item.opts))
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()
const aceita = (t: Achado) => [t.item.ans as string, ...(t.item.tambemAceita ?? [])]

describe('o que dá para decidir sem julgar o inglês', () => {
  it('há exercício para varrer, nos dois cursos', () => {
    // Sem isto, tudo abaixo passa num currículo vazio.
    expect(TODOS.length).toBeGreaterThan(2000)
    expect(digitadas.length).toBeGreaterThan(500)
    expect(escolhas.length).toBeGreaterThan(500)
    expect(new Set(TODOS.map(t => t.curso)).size).toBe(2)
  })

  it('a mesma pergunta nunca tem gabaritos que se contradizem', () => {
    /*
     * O defeito de "Eu tenho dois irmãos.". A conferência é feita pelo
     * corretor DE VERDADE (`conferirTexto`), e não por comparação de texto:
     * o que importa não é se os gabaritos são iguais, é se a resposta de um
     * passaria no outro. "Eu sou a Maria" e "Eu sou Maria" são gabaritos
     * diferentes que se aceitam, e isso não é defeito nenhum.
     */
    const porPergunta = new Map<string, Achado[]>()
    for (const t of digitadas) {
      const chave = `${t.curso}|${norm(t.item.q!)}`
      porPergunta.set(chave, [...(porPergunta.get(chave) ?? []), t])
    }

    const brigando: string[] = []
    for (const [chave, copias] of porPergunta) {
      if (copias.length < 2) continue
      for (const a of copias) {
        for (const b of copias) {
          if (a === b) continue
          const passa = conferirTexto(a.item.ans as string, b.item.ans as string, b.item.tambemAceita)
          if (passa === 'errado') {
            brigando.push(`${chave}: "${a.item.ans}" (${a.modulo} ${a.unidade}) é reprovado em ${b.modulo} "${b.unidade}", que espera "${b.item.ans}"`)
          }
        }
      }
    }
    expect(brigando).toEqual([])
  })

  it('toda múltipla escolha tem opções distintas e um índice que existe', () => {
    const quebradas = escolhas.filter(t => {
      const opts = t.item.opts!
      const i = t.item.ans
      return new Set(opts.map(norm)).size !== opts.length
        || typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= opts.length
    }).map(t => `${t.curso} ${t.modulo} "${t.item.q}" ${JSON.stringify(t.item.opts)} ans=${t.item.ans}`)
    expect(quebradas).toEqual([])
  })

  it('nenhuma variante aceita repete o próprio gabarito', () => {
    // `tambemAceita` que repete a resposta não aceita nada de novo — é a
    // marca de um conserto que não consertou.
    const inúteis = digitadas
      .filter(t => (t.item.tambemAceita ?? []).some(v => norm(v) === norm(t.item.ans as string)))
      .map(t => `${t.modulo} "${t.item.q}"`)
    expect(inúteis).toEqual([])
  })
})

/**
 * Os conjuntos que a própria unidade ensina como intercambiáveis.
 *
 * Cada entrada é uma decisão tomada à mão, com o motivo. O teste abaixo cobra
 * que o gabarito aceite o conjunto inteiro onde ele cabe — é o que impede uma
 * re-geração do currículo de voltar a reprovar quem usou a palavra que a
 * unidade acabou de ensinar.
 */
const ENSINADOS_JUNTOS: { nome: string; porque: string; itens: { q: string; aceita: string[] }[] }[] = [
  {
    nome: 'verbos de ligação diante de adjetivo',
    porque:
      'A unidade apresenta feel, look e seem como o mesmo movimento ("You look tired", '
      + '"I feel nervous", "They seem excited") e o banco de palavras do enunciado traz os três. '
      + 'Numa frase sem mais contexto, os três são inglês correto — "He looks angry", "He seems '
      + 'angry" e "He feels angry" dizem coisas diferentes e nenhuma está errada.',
    itens: [
      { q: 'She ___ very happy today. She got a new job!', aceita: ['feels', 'looks', 'seems'] },
      { q: 'You ___ tired. Did you sleep well last night?', aceita: ['look', 'seem', 'feel'] },
      { q: 'They ___ excited about the wedding.', aceita: ['seem', 'look', 'feel'] },
      { q: 'He ___ angry after the meeting.', aceita: ['looks', 'seems', 'feels'] },
      { q: 'I ___ nervous when I speak in public.', aceita: ['feel', 'look', 'seem'] },
      { q: 'I ___ tired after work.', aceita: ['feel', 'look', 'seem'] },
      { q: 'You ___ very happy today.', aceita: ['look', 'seem', 'feel'] },
      { q: 'He ___ worried about something.', aceita: ['seems', 'looks', 'feels'] },
    ],
  },
  {
    nome: 'that e which na oração restritiva',
    porque:
      'A unidade ensina o contraste pela VÍRGULA: sem vírgula a oração é restritiva, com vírgula '
      + 'não é. Na restritiva com antecedente de coisa, "which" é inglês padrão tanto quanto '
      + '"that" — e o exercício irmão, o da vírgula, continua recusando "that", que ali é '
      + 'agramatical de verdade. O contraste segue ensinando; o que acabou foi reprovar quem '
      + 'escreveu a forma certa.',
    itens: [
      { q: 'The only file ___ contains the original data has been corrupted.', aceita: ['that', 'which'] },
      { q: 'The report ___ I sent yesterday needs revision.', aceita: ['that', 'which'] },
      { q: 'The house ___ we bought is small.', aceita: ['that', 'which'] },
      { q: 'The only thing ___ matters is the result.', aceita: ['that', 'which'] },
      { q: 'It is the price ___ worries me.', aceita: ['that', 'which'] },
      { q: 'It was the delay ___ caused the problem.', aceita: ['that', 'which'] },
    ],
  },
]

describe('quando a unidade ensinou as duas palavras, o gabarito aceita as duas', () => {
  for (const grupo of ENSINADOS_JUNTOS) {
    describe(grupo.nome, () => {
      for (const alvo of grupo.itens) {
        it(`"${alvo.q}"`, () => {
          const achados = digitadas.filter(t => norm(t.item.q!) === norm(alvo.q))
          expect(achados.length, 'a pergunta sumiu do currículo').toBeGreaterThan(0)
          for (const t of achados) {
            for (const palavra of alvo.aceita) {
              expect(
                conferirTexto(palavra, t.item.ans as string, t.item.tambemAceita),
                `${t.modulo} "${t.unidade}": "${palavra}" devia passar`,
              ).not.toBe('errado')
            }
          }
        })
      }
    })
  }
})

/**
 * As três perguntas que não tinham resposta única, e o que as fechou.
 *
 * Aqui o conserto não foi aceitar mais respostas — foi dar à frase o que
 * escolhe entre elas. Uma lacuna que aceita tudo não ensina nada; o que
 * faltava era o pedaço de frase que torna uma resposta a certa.
 */
const FECHADAS_A_MAO: {
  /**
   * Onde a pergunta mora. Importa porque "I ___ with your opinion." EXISTE
   * nos dois formatos, e só a lacuna tinha defeito: a múltipla escolha com as
   * mesmas palavras é boa e fica. Procurar o texto no currículo inteiro
   * acusaria a boa junto.
   */
  onde: 'digitada' | 'escolha'
  antes: string; agora: string; escolhe: string; porque: string
}[] = [
  {
    onde: 'digitada',
    antes: 'I ___ with your opinion.',
    agora: 'I ___ with your opinion — you are completely right.',
    escolhe: 'you are completely right',
    porque: '"disagree" cabia exatamente igual, e nada na frase decidia.',
  },
  {
    onde: 'digitada',
    antes: 'I ___ with your plan about the new project.',
    agora: 'I ___ with your plan — it is exactly what we need.',
    escolhe: 'exactly what we need',
    porque: 'o mesmo defeito, na unidade que a auditoria não viu.',
  },
  {
    onde: 'escolha',
    antes: "Complete the sentence: 'I ___ agree with your suggestion about the budget.'",
    agora: "Complete the sentence: 'I ___ agree with your suggestion — the first half works, the rest does not.'",
    escolhe: 'the first half works, the rest does not',
    porque: 'partially, never, always e hardly são as quatro gramaticais; sem contexto, as quatro passavam.',
  },
]

describe('as perguntas sem resposta única não voltam', () => {
  const perguntas = new Set(TODOS.filter(t => t.item.q).map(t => norm(t.item.q!)))
  const porFormato = {
    digitada: new Set(digitadas.map(t => norm(t.item.q!))),
    escolha: new Set(escolhas.filter(t => t.item.q).map(t => norm(t.item.q!))),
  }

  for (const caso of FECHADAS_A_MAO) {
    it(`"${caso.antes.slice(0, 50)}…" — ${caso.porque}`, () => {
      const pool = porFormato[caso.onde]
      expect(pool.has(norm(caso.antes)), 'a versão ambígua voltou').toBe(false)
      expect(pool.has(norm(caso.agora)), 'a versão consertada sumiu').toBe(true)
      // O conserto é o pedaço de frase que escolhe: sem ele, a pergunta volta
      // a ter quatro respostas e este teste passaria com a frase vazia.
      expect(norm(caso.agora)).toContain(norm(caso.escolhe))
    })
  }

  it('a lacuna de verbo aberto ganhou a dica que o arquivo já usava', () => {
    // "He didn't ___ the film." aceitava watch, see, finish, enjoy… A matéria
    // é a forma base depois de "didn't", não qual verbo é.
    expect(perguntas.has(norm('He didn\'t ___ the film.'))).toBe(false)
    expect(perguntas.has(norm('He didn\'t ___ the film. (like)'))).toBe(true)
  })

  it('o que a auditoria apontou e não era defeito continua como está', () => {
    /*
     * Duas das cinco acusações eram falsas, e as duas perguntas são BOAS. Se
     * alguém "consertar" uma delas um dia, que seja por um motivo novo e não
     * por aquela linha da auditoria.
     */
    const mc = escolhas.find(t => norm(t.item.q!) === norm('I ___ with your opinion.'))
    expect(mc, 'a múltipla escolha de "I agree" sumiu').toBeTruthy()
    expect(mc!.item.opts).toEqual(['am agree', 'agree', 'am agreeing', 'is agree'])
    expect(mc!.item.opts![mc!.item.ans as number]).toBe('agree')

    const partly = escolhas.find(t => norm(t.item.q!) === norm('I ___ agree — some parts are good.'))
    expect(partly, 'a múltipla escolha de "partly" sumiu').toBeTruthy()
    expect(partly!.item.opts![partly!.item.ans as number]).toBe('partly')
  })
})
