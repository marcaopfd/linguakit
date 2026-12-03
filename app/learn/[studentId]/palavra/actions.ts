'use server'

import { type GuessResult, plain, scoreGuess, wordOfTheDay } from '@/lib/daily-word'
import { meaningOf } from '@/lib/word-meanings-pt'
import { meaningOfEn } from '@/lib/word-meanings-en'
import { isRealWord } from '@/lib/word-dictionary-pt'
import { isRealWordEn } from '@/lib/word-dictionary-en'

/**
 * Scoring happens here so the answer never reaches the browser.
 *
 * Sent as a prop it would sit in the page source, readable by anyone curious
 * enough to look — which is most of the fun gone for the price of one glance.
 * The guess goes out, the colours come back, and the word stays on the server
 * until the game is over.
 *
 * The dictionaries live here for the same reason and one more: twenty-five
 * thousand words across the two of them have no business in a phone's download
 * when the only question ever asked of them is answered here.
 *
 * Be straight about the limit: there is no server-side game state, so nothing
 * stops someone calling the reveal below before they have used their tries.
 * Closing that needs somewhere to keep each player's day, and the thing worth
 * preventing — the word being visible by accident — is already prevented.
 */

function course(value: string): 'en' | 'pt' {
  return value === 'en' ? 'en' : 'pt'
}

export async function scoreGuessAction(forCourse: string, guess: string): Promise<GuessResult> {
  const lang = course(forCourse)
  const answer = wordOfTheDay(lang)
  const flat = plain(guess).slice(0, answer.length)

  // Cada curso tem o dicionário da sua língua, senão o jogo recusaria toda
  // palavra certa: "bread" não está no dicionário português e "pedra" não
  // está no inglês. Em um e em outro a resposta do dia está sempre dentro,
  // então isto nunca pode recusar a única palavra que o jogador procura.
  const existe = lang === 'en' ? isRealWordEn(flat) : isRealWord(flat)
  if (!existe) return { ok: false, reason: 'unknown-word' }

  return { ok: true, marks: scoreGuess(flat, answer) }
}

/**
 * Asked for only once the game is over, when there is nothing left to spoil.
 *
 * `readIn` is the language the learner reads, which is never the language of
 * the word — the word is in the language being taught. A Brazilian who gets
 * "glean" is told what it means in Portuguese; someone learning Portuguese
 * gets "verba" explained in English. The view knows which, so it says.
 *
 * It is only the Portuguese table that needs telling: its words are read by
 * both kinds of learner. The English table has one reader and no choice to
 * make — see lib/word-meanings-en.ts.
 */
export async function revealAnswerAction(
  forCourse: string,
  readIn: string,
): Promise<{ word: string; meaning: string | null }> {
  const lang = course(forCourse)
  const word = wordOfTheDay(lang)
  const meaning = lang === 'en'
    ? meaningOfEn(word)
    : meaningOf(word, readIn.startsWith('pt') ? 'pt' : 'en')
  return { word, meaning }
}
