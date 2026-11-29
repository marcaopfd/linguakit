import { describe, expect, it } from 'vitest'
import {
  ROUND_SIZE, buildDrill, conferirTexto, isCorrect, nextUnitIndex, roundBounds, roundCount,
  roundOf, spokenAnswer,
} from '@/lib/drill'
import type { Unit } from '@/lib/curriculum'

const unit = {
  exercises: [
    { type: 'Multiple choice', instruction: 'Pick one.', items: [
      { q: 'Ela ___ médica.', opts: ['sou', 'é', 'são'], ans: 1 },
      { q: 'Eu ___ aqui.', opts: ['é', 'estou'], ans: 1 },
    ] },
    { type: 'Fill in the blank', instruction: 'Complete.', items: [
      { q: 'Eu ___ Sarah.', ans: 'sou' },
    ] },
  ],
  extraExercises: [
    { type: 'Translation', instruction: 'Translate.', items: [
      { q: 'Eu sou médico.', ans: 'I am a doctor.' },
    ] },
  ],
} as unknown as Unit

describe('buildDrill', () => {
  it('flattens every block into one list, core before extra', () => {
    const items = buildDrill(unit)
    expect(items.map(i => i.key)).toEqual(['c0-0', 'c0-1', 'c1-0', 'x0-0'])
  })

  it('uses the same item keys as the lesson, so an answer is not counted twice', () => {
    const items = buildDrill(unit)
    expect(items[0].key).toBe('c0-0')
    expect(items.at(-1)!.key).toBe('x0-0')
  })

  it('carries the option list only for multiple choice', () => {
    const [mc, , fill] = buildDrill(unit)
    expect(mc.options).toEqual(['sou', 'é', 'são'])
    expect(fill.options).toBeUndefined()
  })

  it('resolves the expected answer to what the learner should see', () => {
    const items = buildDrill(unit)
    expect(items[0].expected).toBe('é')          // option text, not the index
    expect(items[2].expected).toBe('sou')        // typed answer as written
    expect(items[3].expected).toBe('I am a doctor.')
  })

  it('survives a unit with no extra practice', () => {
    const bare = { exercises: unit.exercises } as unknown as Unit
    expect(buildDrill(bare)).toHaveLength(3)
  })

  it('survives a unit with no exercises at all', () => {
    expect(buildDrill({} as Unit)).toEqual([])
  })
})

describe('isCorrect', () => {
  const [mc, , fill, translation] = buildDrill(unit)

  it('judges multiple choice by the chosen index', () => {
    expect(isCorrect(mc, 1)).toBe(true)
    expect(isCorrect(mc, 0)).toBe(false)
  })

  it('forgives case and surrounding space on a typed answer', () => {
    expect(isCorrect(fill, '  SOU ')).toBe(true)
    expect(isCorrect(translation, 'i am a doctor.')).toBe(true)
  })

  it('rejects a wrong typed answer', () => {
    expect(isCorrect(fill, 'estou')).toBe(false)
    expect(isCorrect(fill, '')).toBe(false)
  })

  it('treats no answer as wrong rather than throwing', () => {
    expect(isCorrect(mc, null)).toBe(false)
    expect(isCorrect(fill, null)).toBe(false)
  })

  it('does not accept an index as an answer to a typed question', () => {
    expect(isCorrect(fill, 0)).toBe(false)
  })

  it('does not fail an answer over the full stop', () => {
    // O ponto final de uma tradução nunca é o que o exercício está medindo,
    // e reprovar por causa dele ensina a copiar pontuação, não a língua.
    expect(isCorrect(translation, 'I am a doctor')).toBe(true)
  })

  it('aceita a resposta sem acento, que é metade do currículo de português', () => {
    // 232 das 583 respostas digitadas do curso têm acento, e quem estuda num
    // teclado americano não as digita. A tela mostra a grafia certa; ver
    // `conferirTexto`.
    const acentuada = { ...fill, expected: 'você está' }
    expect(isCorrect(acentuada, 'voce esta')).toBe(true)
    expect(conferirTexto('voce esta', 'você está')).toBe('sem-acento')
    expect(conferirTexto('você está', 'você está')).toBe('exato')
  })

  it('aceita as outras formas certas da mesma frase', () => {
    const comVariantes = { ...translation, tambemAceita: ['Eu sou médico.'] }
    expect(isCorrect(comVariantes, 'Eu sou médico')).toBe(true)
    expect(isCorrect(comVariantes, 'Eu sou medico')).toBe(true)
    expect(isCorrect(comVariantes, 'Eu sou dentista')).toBe(false)
  })

  describe('when the item is judged loosely', () => {
    const dictation = { ...fill, expected: 'Até amanhã, tudo bem?', compare: 'loose' as const }

    it('forgives accents, since the ear is what is being trained', () => {
      expect(isCorrect(dictation, 'ate amanha, tudo bem?')).toBe(true)
    })

    it('forgives punctuation and extra spacing', () => {
      expect(isCorrect(dictation, 'Até amanhã tudo bem')).toBe(true)
      expect(isCorrect(dictation, '  até   amanhã  tudo bem  ')).toBe(true)
    })

    it('still rejects the wrong words', () => {
      expect(isCorrect(dictation, 'até logo tudo bem')).toBe(false)
      expect(isCorrect(dictation, '')).toBe(false)
    })
  })
})

describe('spokenAnswer', () => {
  it('reads a gapped sentence back whole, which is the useful audio', () => {
    expect(spokenAnswer('Eu ___ Sarah.', 'sou')).toBe('Eu sou Sarah.')
    expect(spokenAnswer('Ela ___ brasileira.', 'é')).toBe('Ela é brasileira.')
  })

  it('falls back to the answer when there is no gap to fill', () => {
    expect(spokenAnswer('I am a doctor.', 'Eu sou médico.')).toBe('Eu sou médico.')
  })

  it('reads the answer alone when the sentence has more than one gap', () => {
    // This used to fill every gap, so "Se eu ___ rico, ___ o mundo." came out
    // as "Se eu fosse rico, fosse o mundo." — a sentence nobody wrote, spoken
    // to someone copying the voice. With one `expected` string there is no way
    // to know which answer goes where, so the sentence is not attempted.
    expect(spokenAnswer('___ e ___', 'oi')).toBe('oi')
    expect(spokenAnswer('Se eu ___ rico, ___ o mundo.', 'fosse')).toBe('fosse')
  })

  it('still builds the sentence when there is exactly one gap', () => {
    expect(spokenAnswer('Eu ___ médico.', 'sou')).toBe('Eu sou médico.')
  })
})

describe('audio on the authored exercises', () => {
  it('gives each one a spoken form, held back until the answer is out', () => {
    for (const item of buildDrill(unit)) {
      expect(item.audio?.text, item.key).toBeTruthy()
      expect(item.audio?.afterAnswer, item.key).toBe(true)
      expect(item.audio?.auto, item.key).toBeFalsy()
    }
  })

  it('speaks the completed sentence for a gap, the answer otherwise', () => {
    const items = buildDrill(unit)
    expect(items.find(i => i.key === 'c1-0')!.audio!.text).toBe('Eu sou Sarah.')
    expect(items.find(i => i.key === 'x0-0')!.audio!.text).toBe('I am a doctor.')
  })
})

describe('ordering', () => {
  it('climbs from recognition to production', () => {
    // Multiple choice before fill in the blank before translation, whichever
    // block they were authored in.
    const stages = buildDrill(unit).map(i => i.stage!)
    expect(stages).toEqual([...stages].sort((a, b) => a - b))
  })

  it('keeps authored order within one step', () => {
    const mc = buildDrill(unit).filter(i => i.type === 'Multiple choice')
    expect(mc.map(i => i.key)).toEqual(['c0-0', 'c0-1'])
  })

  it('leaves the generated activities out unless asked for them', () => {
    expect(buildDrill(unit).every(i => /^[cx]/.test(i.key))).toBe(true)
  })
})

describe('rounds', () => {
  it('splits a full unit into a handful of rounds', () => {
    expect(roundCount(36)).toBe(3)
    expect(roundCount(42)).toBe(4)
  })

  it('never leaves a stub round at the end', () => {
    for (let total = 1; total <= 120; total++) {
      const n = roundCount(total)
      const sizes = Array.from({ length: n }, (_, r) => {
        const { start, end } = roundBounds(r, total)
        return end - start
      })

      expect(sizes.reduce((a, b) => a + b, 0), `total ${total}`).toBe(total)
      for (const size of sizes) expect(size, `total ${total}`).toBeGreaterThan(0)

      // Rounds stay within one question of each other, so none is a stub.
      expect(Math.max(...sizes) - Math.min(...sizes), `total ${total}`).toBeLessThanOrEqual(1)
      if (total > ROUND_SIZE) {
        expect(Math.min(...sizes), `total ${total}`).toBeGreaterThan(ROUND_SIZE / 2)
      }
    }
  })

  it('keeps one round for a short unit instead of inventing a second', () => {
    expect(roundCount(1)).toBe(1)
    expect(roundCount(6)).toBe(1)
    expect(roundBounds(0, 6)).toEqual({ start: 0, end: 6 })
  })

  it('places every index in exactly the round that contains it', () => {
    for (const total of [1, 7, 12, 13, 36, 42, 97]) {
      for (let i = 0; i < total; i++) {
        const { start, end } = roundBounds(roundOf(i, total), total)
        expect(i, `${i} of ${total}`).toBeGreaterThanOrEqual(start)
        expect(i, `${i} of ${total}`).toBeLessThan(end)
      }
    }
  })

  it('reads a boundary as the end of the round before it', () => {
    // What the drill relies on to know a round just finished.
    const { end } = roundBounds(0, 36)
    expect(end).toBe(12)
    expect(roundOf(11, 36)).toBe(0)
    expect(roundOf(12, 36)).toBe(1)
  })

  it('clamps a round number that ran past the last one', () => {
    expect(roundBounds(99, 36)).toEqual(roundBounds(2, 36))
    expect(roundOf(99, 36)).toBe(2)
  })
})

describe('nextUnitIndex', () => {
  it('advances within the module', () => {
    expect(nextUnitIndex(0, 12)).toBe(1)
    expect(nextUnitIndex(10, 12)).toBe(11)
  })

  it('stops at the last unit instead of running past it', () => {
    expect(nextUnitIndex(11, 12)).toBeNull()
  })
})
