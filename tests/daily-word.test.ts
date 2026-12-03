import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import {
  BANDS, MAX_TRIES, WORD_LENGTH, bandOfTheDay, dayKey, dayNumber, daysBeforeRepeat,
  msUntilNextWord, plain, poolSize, scoreGuess, wordOfTheDay,
} from '@/lib/daily-word'
import { DICTIONARY_SIZE, isRealWord } from '@/lib/word-dictionary-pt'
import { DICTIONARY_SIZE_EN, isRealWordEn } from '@/lib/word-dictionary-en'
import { PT_EASY, PT_HARD, PT_MEDIUM } from '@/lib/word-list-pt'
import { EN_EASY, EN_HARD, EN_MEDIUM } from '@/lib/word-list-en'
import { PT_MEANINGS, meaningOf } from '@/lib/word-meanings-pt'
import { EN_MEANINGS, meaningOfEn } from '@/lib/word-meanings-en'

/** Comments explain these rules, so they must not be mistaken for code. */
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('scoreGuess', () => {
  it('marks the easy case', () => {
    expect(scoreGuess('verde', 'verde')).toEqual(['right', 'right', 'right', 'right', 'right'])
    expect(scoreGuess('preto', 'verde')).toEqual(['absent', 'moved', 'moved', 'absent', 'absent'])
  })

  it('spends a letter once, even when the guess asks for it twice', () => {
    // The answer's two o's are both taken by the exact matches, so neither of
    // the guess's o's can also be "somewhere else".
    expect(scoreGuess('ovo', 'oco')).toEqual(['right', 'absent', 'right'])
  })

  it('does not credit a repeat the answer does not have', () => {
    expect(scoreGuess('aaab', 'abbb')).toEqual(['right', 'absent', 'absent', 'right'])
    expect(scoreGuess('aaaa', 'abab')).toEqual(['right', 'absent', 'right', 'absent'])
  })

  it('credits every repeat the answer does have', () => {
    expect(scoreGuess('aabb', 'bbaa')).toEqual(['moved', 'moved', 'moved', 'moved'])
  })

  it('prefers the exact position over an earlier near miss', () => {
    // The single "a" belongs to position 2, not to position 0.
    expect(scoreGuess('aba', 'cba')).toEqual(['absent', 'right', 'right'])
  })

  it('ignores accents, which nobody should have to type', () => {
    expect(scoreGuess('irmao', 'irmão')).toEqual(['right', 'right', 'right', 'right', 'right'])
    expect(scoreGuess('cafe', 'café')).toEqual(['right', 'right', 'right', 'right'])
  })

  it('ignores case', () => {
    expect(scoreGuess('VERDE', 'verde').every(m => m === 'right')).toBe(true)
  })
})

describe('the word of the day', () => {
  const noon = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d, 15, 0, 0))

  it('is the same for everyone on the same day', () => {
    const a = wordOfTheDay('pt', noon(2026, 5, 10))
    const b = wordOfTheDay('pt', new Date(Date.UTC(2026, 5, 10, 20, 30)))
    expect(a).toBe(b)
  })

  it('changes when the day does', () => {
    expect(wordOfTheDay('pt', noon(2026, 5, 10))).not.toBe(wordOfTheDay('pt', noon(2026, 5, 11)))
  })

  it('gives the two courses their own words', () => {
    expect(wordOfTheDay('pt', noon(2026, 5, 10))).not.toBe(wordOfTheDay('en', noon(2026, 5, 10)))
  })

  it('turns over at midnight in Brazil, not at nine in the evening', () => {
    // 02:00 UTC on the 11th is still the 10th in São Paulo.
    const lateOn10th = new Date(Date.UTC(2026, 5, 11, 2, 0))
    const earlyOn11th = new Date(Date.UTC(2026, 5, 11, 4, 0))
    expect(wordOfTheDay('pt', lateOn10th)).toBe(wordOfTheDay('pt', noon(2026, 5, 10)))
    expect(wordOfTheDay('pt', earlyOn11th)).not.toBe(wordOfTheDay('pt', lateOn10th))
  })

  it('climbs easy, medium, hard and starts again', () => {
    const start = noon(2026, 5, 10)
    const bands = Array.from({ length: 9 }, (_, i) =>
      bandOfTheDay(new Date(start.getTime() + i * 86400000)))
    // Whichever band today lands on, the next two are the other two in order.
    const first = BANDS.indexOf(bands[0])
    bands.forEach((band, i) => {
      expect(band, `day ${i}`).toBe(BANDS[(first + i) % 3])
    })
  })

  it('gets through a year without repeating an answer', () => {
    for (const course of ['pt', 'en'] as const) {
      expect(daysBeforeRepeat(course), course).toBeGreaterThanOrEqual(365)

      const start = noon(2026, 5, 10)
      const seen = new Set<string>()
      for (let i = 0; i < 365; i++) {
        seen.add(wordOfTheDay(course, new Date(start.getTime() + i * 86400000)))
      }
      expect(seen.size, course).toBe(365)
    }
  })

  it('holds more than the three hundred and sixty five a year needs', () => {
    expect(poolSize('pt')).toBeGreaterThanOrEqual(365)
    expect(poolSize('en')).toBeGreaterThanOrEqual(365)
  })

  it('only ever picks a word of exactly five letters', () => {
    const start = noon(2026, 0, 1)
    for (const course of ['pt', 'en'] as const) {
      for (let i = 0; i < 400; i++) {
        const word = wordOfTheDay(course, new Date(start.getTime() + i * 86400000))
        expect(plain(word).length, word).toBe(WORD_LENGTH)
        expect(word, word).toMatch(/^[a-zà-ÿ]+$/)
      }
    }
  })

  it('survives a clock set before the game existed', () => {
    expect(wordOfTheDay('pt', new Date(Date.UTC(2001, 0, 1)))).toBeTruthy()
    expect(dayNumber(new Date(Date.UTC(2001, 0, 1)))).toBeLessThan(0)
  })
})

describe('the day itself', () => {
  it('labels the day the word belongs to', () => {
    expect(dayKey(new Date(Date.UTC(2026, 5, 11, 2, 0)))).toBe('2026-06-10')
    expect(dayKey(new Date(Date.UTC(2026, 5, 11, 4, 0)))).toBe('2026-06-11')
  })

  it('counts down to the next word without ever going negative', () => {
    for (const hour of [0, 3, 12, 23]) {
      const ms = msUntilNextWord(new Date(Date.UTC(2026, 5, 10, hour)))
      expect(ms).toBeGreaterThan(0)
      expect(ms).toBeLessThanOrEqual(86400000)
    }
  })
})

describe('the rules', () => {
  it('gives six tries, as the game everybody knows does', () => {
    expect(MAX_TRIES).toBe(6)
  })
})

/*
 * ─── SIGNIFICADO E DICIONÁRIO ─────────────────────────────────────────────
 *
 * Os dois arquivos de significado diziam no cabeçalho que um teste os mantinha
 * em dia com as listas. Não mantinha: PT_MEANINGS e isRealWord estavam
 * IMPORTADOS aqui e nenhuma linha chegava a usá-los. Então a promessa valia
 * para os dois lados, e agora vale de verdade.
 */

const TODAS = {
  pt: [...PT_EASY, ...PT_MEDIUM, ...PT_HARD] as readonly string[],
  en: [...EN_EASY, ...EN_MEDIUM, ...EN_HARD] as readonly string[],
}

describe('toda resposta tem o que ela quer dizer', () => {
  it('cobre as quatrocentas e tantas palavras portuguesas, nos dois idiomas', () => {
    const sem = TODAS.pt.filter(w => !meaningOf(w, 'pt') || !meaningOf(w, 'en'))
    expect(sem, `sem significado: ${sem.join(', ')}`).toEqual([])
  })

  it('cobre as palavras inglesas', () => {
    const sem = TODAS.en.filter(w => !meaningOfEn(w))
    expect(sem, `sem significado: ${sem.join(', ')}`).toEqual([])
  })

  it('não guarda significado de palavra que saiu da lista', () => {
    // Uma resposta tirada da lista deixa o significado dela para trás, e
    // ninguém percebe: o cartão de resultado nunca mais o mostra. Isto é o
    // que avisa — e foi o que sobrou quando color, honor, ardor, arbor,
    // furor e truck saíram por causa do inglês britânico.
    const orfas = Object.keys(EN_MEANINGS).filter(w => !TODAS.en.includes(w))
    expect(orfas, `órfãos: ${orfas.join(', ')}`).toEqual([])
    const orfasPt = Object.keys(PT_MEANINGS).filter(w => !TODAS.pt.includes(w))
    expect(orfasPt, `órfãos: ${orfasPt.join(', ')}`).toEqual([])
  })

  it('escreve frase, não repete a palavra como se fosse definição', () => {
    for (const [w, sig] of Object.entries(EN_MEANINGS)) {
      expect(sig.length, w).toBeGreaterThanOrEqual(3)
      expect(sig.trim(), w).toBe(sig)
      expect(sig.endsWith('.'), `${w}: ${sig}`).toBe(true)
      expect(sig.toLowerCase(), w).not.toBe(w)
    }
  })

  it('não dá a mesma definição a duas palavras diferentes', () => {
    // Duas respostas com a mesma linha quase sempre é cópia esquecida — era
    // o caso de "start" e "begin", os dois com "Começar." e nada mais. E a
    // diferença entre eles é justamente o que o aluno precisa saber.
    for (const tabela of [
      Object.entries(EN_MEANINGS),
      Object.entries(PT_MEANINGS).map(([w, m]) => [w, m.pt] as const),
    ]) {
      const vistos = new Map<string, string>()
      for (const [w, sig] of tabela) {
        expect(vistos.get(sig), `${w} e ${vistos.get(sig)}: "${sig}"`).toBeUndefined()
        vistos.set(sig, w)
      }
    }
  })
})

describe('o dicionário de chutes', () => {
  it('nunca recusa a resposta do dia — em nenhum dos dois cursos', () => {
    // A pior falha possível do jogo: a pessoa digita a palavra certa e ouve
    // que não é palavra. Toda resposta das duas listas tem de passar.
    const recusadasPt = TODAS.pt.filter(w => !isRealWord(plain(w)))
    expect(recusadasPt, `recusadas: ${recusadasPt.join(', ')}`).toEqual([])
    const recusadasEn = TODAS.en.filter(w => !isRealWordEn(w))
    expect(recusadasEn, `recusadas: ${recusadasEn.join(', ')}`).toEqual([])
  })

  it('aceita palavra inglesa comum que não é resposta', () => {
    // O Webster's de 1913 é lista de lemas, então os plurais tiveram de ser
    // somados à mão. Estes quatro não estavam lá, e recusar um deles faz o
    // jogo parecer quebrado para quem acertou uma palavra de verdade.
    for (const w of ['books', 'roads', 'shoes', 'hours', 'grape', 'mango', 'lorry', 'spoon'])
      expect(isRealWordEn(w), w).toBe(true)
  })

  it('continua aceitando a grafia americana como chute', () => {
    // Saíram das RESPOSTAS porque o curso é britânico, não do dicionário:
    // quem digitar "color" não merece ouvir que não é palavra.
    for (const w of ['color', 'honor', 'ardor', 'arbor', 'furor', 'truck'])
      expect(isRealWordEn(w), w).toBe(true)
  })

  it('recusa o que não é palavra', () => {
    for (const lixo of ['zzzzz', 'qwert', 'aaaaa'])
      expect(isRealWordEn(lixo), lixo).toBe(false)
    expect(isRealWord('zzzzz')).toBe(false)
  })

  it('tem tamanho de dicionário, não de lista de respostas', () => {
    expect(DICTIONARY_SIZE).toBeGreaterThan(8000)
    expect(DICTIONARY_SIZE_EN).toBeGreaterThan(8000)
  })
})

describe('a sequência de dias atravessa a troca de idioma', () => {
  const src = stripComments(
    readFileSync(join(__dirname, '..', 'app/learn/[studentId]/palavra/view.tsx'), 'utf8'))

  it('adota a sequência guardada sob a chave antiga', () => {
    // Quem estuda inglês jogava em português e guardava sob `lk_word_pt`.
    // Trocar a palavra troca a chave, e a sequência — a única coisa que as
    // pessoas cuidam neste jogo — iria a zero sem explicação nenhuma.
    expect(src).toMatch(/localStorage\.getItem\('lk_word_pt'\)/)
    expect(src).toMatch(/course === 'en'/)
  })

  it('não traz os chutes junto, que eram de outra palavra', () => {
    // O tabuleiro de ontem em português no lugar do de hoje em inglês seria
    // pior do que perder a sequência.
    const bloco = src.slice(src.indexOf("getItem('lk_word_pt')"))
    expect(bloco.slice(0, 400)).toMatch(/guesses: \[\]/)
    expect(bloco.slice(0, 400)).toMatch(/day: ''/)
  })
})

describe('whose language the word is in', () => {
  const src = stripComments(
    readFileSync(join(__dirname, '..', 'app/learn/[studentId]/palavra/page.tsx'), 'utf8'))

  it('is the language of the course, not one language for everybody', () => {
    expect(src).toMatch(/course=\{courseLang\(course\)\}/)
    // Era português para os dois cursos, e quem estudava inglês gastava os
    // cinco minutos do dia na língua que já fala. Se um dia voltar a ser uma
    // língua só, que seja decisão escrita, não uma linha que entrou calada.
    expect(src).not.toMatch(/course="(en|pt)"/)
  })

  it('speaks the answer in the language the answer is written in', () => {
    // A interface segue o aluno; a voz segue a palavra. Ler "salvo" com voz
    // americana era o defeito, e ler "glean" com voz brasileira é o mesmo
    // defeito pelo outro lado. Nenhuma língua fixa no accentTag desta página.
    expect(src).toMatch(/const tag = accentTag\(course, student\.accent\)/)
    expect(src).toMatch(/speakLang=\{tag\}/)
    expect(src).not.toMatch(/accentTag\('(en|pt)'/)
  })
})
