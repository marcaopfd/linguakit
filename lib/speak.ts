'use client'

import { normaliseForSpeech } from './speech-text'

/**
 * Text-to-speech through the browser's built-in Web Speech API.
 *
 * No server, no API key, no per-use cost. The trade-off is that voice quality
 * depends on the learner's device: macOS and iOS ship good voices, Android
 * relies on Google TTS, and older Windows is noticeably worse. Treat it as a
 * pronunciation hint, not studio audio.
 */

/**
 * Apple ships joke voices (Boing, Bubbles, Bad News...) in the same list as
 * real ones, and some are tagged en-US. Picking by language alone can land on
 * one of these, so they are excluded by name.
 */
const NOVELTY_VOICES = new Set([
  'Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos',
  'Good News', 'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper',
  'Wobble', 'Zarvox', 'Deranged', 'Hysterical', 'Junior', 'Princess',
  'Ralph', 'Fred', 'Kathy', 'Grandma', 'Grandpa', 'Rocko', 'Shelley',
  'Sandy', 'Flo', 'Eddy', 'Reed',
])

/** Known-good voices per language, best first. Missing ones are skipped. */
const PREFERRED: Record<string, string[]> = {
  'pt-BR': ['Luciana', 'Google português do Brasil', 'Microsoft Francisca', 'Fernanda'],
  // Joana is the Portugal voice on macOS, not a Brazilian one.
  'pt-PT': ['Joana', 'Catarina', 'Google português', 'Microsoft Helia'],
  'en-US': ['Samantha', 'Google US English', 'Microsoft Aria', 'Alex', 'Ava'],
  'en-IE': ['Moira', 'Microsoft Emily'],
  'en-GB': ['Daniel', 'Kate', 'Serena', 'Google UK English Female', 'Microsoft Libby'],
  'en-AU': ['Karen', 'Catherine', 'Matilda', 'Microsoft Natasha'],
  'en-CA': ['Microsoft Clara', 'Microsoft Liam'],
}

/**
 * The text tidying lives in a non-client module so the server can use it too,
 * and is re-exported here because this is where callers already look for it.
 */
export { firstVariant, normaliseForSpeech } from './speech-text'

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

/**
 * Voices load asynchronously in some browsers: the first getVoices() can return
 * an empty array, with the real list arriving on the voiceschanged event.
 */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([])

  const existing = window.speechSynthesis.getVoices()
  if (existing.length) return Promise.resolve(existing)

  return new Promise(resolve => {
    const done = () => resolve(window.speechSynthesis.getVoices())
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true })
    // Safari sometimes never fires the event; don't hang on it.
    setTimeout(done, 1500)
  })
}

export function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | null {
  const base = lang.split('-')[0]
  const usable = voices.filter(v => !NOVELTY_VOICES.has(v.name))

  const exact = usable.filter(v => v.lang.replace('_', '-') === lang)
  const sameLanguage = usable.filter(v => v.lang.startsWith(base))
  const pool = exact.length ? exact : sameLanguage
  if (!pool.length) return null

  for (const name of PREFERRED[lang] ?? []) {
    const match = pool.find(v => v.name === name || v.name.startsWith(name))
    if (match) return match
  }

  // Local voices work offline and start instantly; network voices can lag.
  return pool.find(v => v.default) ?? pool.find(v => v.localService) ?? pool[0]
}

/**
 * QUAL FALA É A MAIS NOVA.
 *
 * O cinto dos 40ms abaixo tem um preço: por 40ms existe uma fala marcada
 * para começar. Quem toca em dois botões de ouvir em seguida — e isso é o
 * normal numa lista de vocabulário — disparava duas, e a primeira, ainda
 * pendurada no `setTimeout`, acordava DEPOIS da segunda e falava por cima
 * dela. Na tela: a pessoa pediu a frase nova e ouviu a antiga.
 *
 * Um contador resolve sem relógio nenhum. Cada `cancelSpeech()` vira a
 * página; a fala que acorda e não é mais da página de agora desiste.
 */
let geracao = 0

export function cancelSpeech() {
  geracao++
  if (speechSupported()) window.speechSynthesis.cancel()
}

/** Speaks one phrase. Resolves when it finishes, is cancelled, or errors. */
export function speak(
  text: string,
  lang: string,
  voice: SpeechSynthesisVoice | null,
  rate = 0.95,
): Promise<void> {
  const spoken = normaliseForSpeech(text)
  if (!speechSupported() || !spoken) return Promise.resolve()

  /*
   * O Safari do iPhone trava quando `cancel()` e `speak()` acontecem no mesmo
   * instante: a fala nova nunca começa, `onend` nunca dispara, e esta Promise
   * fica pendurada para sempre. Na tela isso é o botão preso em "falando" e
   * mudo — e como o botão de ouvir é o controle mais usado do curso, o
   * aparelho inteiro parece ter quebrado.
   *
   * Dois cintos, porque um só não basta:
   *
   * 1. Depois de um `cancel()` que realmente cancelou alguma coisa, a fala
   *    nova espera um quadro e pouco. Não há evento para "terminei de
   *    cancelar", então é tempo mesmo — 40ms, imperceptível para quem toca.
   *
   * 2. Um prazo máximo, calculado pelo tamanho do texto. Se nem assim a fala
   *    começar ou terminar, a Promise resolve sozinha e a tela volta ao
   *    normal. Uma frase do curso raramente passa de 15 palavras; a conta dá
   *    folga de sobra e ainda assim termina.
   */
  const estavaFalando = window.speechSynthesis.speaking || window.speechSynthesis.pending
  cancelSpeech()
  // DEPOIS do cancel, que acabou de invalidar o que estava marcado: esta é
  // a fala de agora, e ela só começa se ainda for a de agora quando acordar.
  const minha = geracao

  return new Promise(resolve => {
    const utterance = new SpeechSynthesisUtterance(spoken)
    utterance.lang = lang
    utterance.rate = rate
    if (voice) utterance.voice = voice

    let settled = false
    let prazo: ReturnType<typeof setTimeout> | undefined
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(prazo)
      resolve()
    }
    utterance.onend = finish
    utterance.onerror = finish

    const comecar = () => {
      if (settled) return
      // Outra fala entrou nos 40ms de espera. Esta não é mais a de agora:
      // resolve em silêncio para o botão sair de "falando".
      if (minha !== geracao) { finish(); return }
      window.speechSynthesis.speak(utterance)
      prazo = setTimeout(finish, prazoDaFala(spoken, rate))
    }

    if (estavaFalando) setTimeout(comecar, 40)
    else comecar()
  })
}

/**
 * Quanto tempo esperar antes de desistir de uma fala, em milissegundos.
 *
 * A base é a velocidade de uma leitura em voz alta — cerca de 12 caracteres
 * por segundo no ritmo normal — dividida pela taxa pedida, mais três segundos
 * de folga para o início da fala. O piso de quatro segundos existe para que
 * uma palavra sozinha não tenha um prazo ridículo.
 */
export function prazoDaFala(texto: string, rate: number): number {
  const segundos = (texto.length / 12) / Math.max(rate, 0.3) + 3
  return Math.max(4000, Math.round(segundos * 1000))
}
