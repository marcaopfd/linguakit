import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cancelSpeech, prazoDaFala, speak } from '@/lib/speak'

/**
 * A FALA VELHA NÃO PODE FALAR POR CIMA DA NOVA.
 *
 * `speak()` tem um cinto para o Safari do iPhone: depois de um `cancel()`
 * que realmente cancelou alguma coisa, a fala nova espera 40ms antes de
 * começar. O preço disso é que por 40ms existe uma fala MARCADA para
 * começar — e quem toca em dois botões de ouvir em seguida (o normal numa
 * lista de vocabulário) disparava duas. A primeira acordava depois da
 * segunda e falava por cima dela: a pessoa pedia a frase nova e ouvia a
 * antiga.
 *
 * Aqui o navegador é de mentira, mas a ordem dos eventos é a de verdade:
 * um relógio falso anda os 40ms e mostra quem chegou a `speak()`.
 */

type Falada = { text: string; lang: string }

let faladas: Falada[]
let cancelamentos: number
let falando: boolean

class UtteranceDeMentira {
  lang = ''
  rate = 1
  voice: unknown = null
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(public text: string) {}
}

beforeEach(() => {
  vi.useFakeTimers()
  faladas = []
  cancelamentos = 0
  falando = false
  const synth = {
    get speaking() { return falando },
    pending: false,
    cancel() { cancelamentos++; falando = false },
    speak(u: UtteranceDeMentira) { faladas.push({ text: u.text, lang: u.lang }); falando = true },
    getVoices: () => [],
    addEventListener: () => {},
  }
  // `speechSupported()` só olha por `window.speechSynthesis`, então um
  // objeto basta: nada em speak.ts toca em DOM.
  ;(globalThis as Record<string, unknown>).window = { speechSynthesis: synth }
  ;(globalThis as Record<string, unknown>).SpeechSynthesisUtterance = UtteranceDeMentira
})

afterEach(() => {
  vi.useRealTimers()
  delete (globalThis as Record<string, unknown>).window
  delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance
})

describe('duas falas pedidas em seguida', () => {
  it('fala só a última, e não a primeira em cima dela', async () => {
    /*
     * A ORDEM REAL, que é mais torta do que parece.
     *
     * No primeiro toque alguma coisa está falando, então ele é o que espera
     * os 40ms. Esse mesmo `cancel()` deixa o navegador em silêncio — e aí o
     * SEGUNDO toque não encontra nada falando e começa na hora. Quarenta
     * milissegundos depois, o primeiro acorda: é ele que falava por cima da
     * fala que a pessoa acabou de pedir.
     */
    falando = true

    const primeira = speak('first sentence', 'en-US', null)
    void speak('second sentence', 'en-US', null)

    // A segunda saiu na frente, porque o cancel da primeira abriu o caminho.
    expect(faladas.map(f => f.text)).toEqual(['second sentence'])

    await vi.advanceTimersByTimeAsync(60)

    // E a primeira NÃO acordou falando: é este o conserto.
    expect(faladas.map(f => f.text)).toEqual(['second sentence'])
    // Ela também não fica pendurada para sempre: resolve sozinha, senão o
    // botão dela fica preso em "falando" e mudo.
    await expect(primeira).resolves.toBeUndefined()
  })

  it('três toques seguidos acabam na terceira, e a primeira nunca fala', async () => {
    falando = true
    void speak('um', 'en-US', null)
    void speak('dois', 'en-US', null)
    void speak('tres', 'en-US', null)
    await vi.advanceTimersByTimeAsync(60)
    // "dois" saiu na hora e foi cancelado por "tres"; "um" estava marcado e
    // desistiu. O que importa é que a ÚLTIMA entregue é a última pedida, e
    // que a primeira não aparece depois dela.
    expect(faladas.map(f => f.text).at(-1)).toBe('tres')
    expect(faladas.map(f => f.text)).not.toContain('um')
  })

  it('um cancelamento solto também desarma a fala que ia começar', async () => {
    // É o caso de quem sai da tela: o componente desmonta e chama
    // cancelSpeech(). Sem o contador, a fala marcada acordava DEPOIS e
    // falava numa tela que a pessoa já tinha deixado.
    falando = true
    const pedida = speak('ficou para tras', 'en-US', null)
    cancelSpeech()
    await vi.advanceTimersByTimeAsync(60)
    expect(faladas).toEqual([])
    await expect(pedida).resolves.toBeUndefined()
  })

  it('uma fala sozinha continua falando, que é o caso normal', async () => {
    // Nada falando: não há espera nenhuma, e a fala sai na hora.
    const pedida = speak('hello there', 'en-GB', null)
    expect(faladas.map(f => f.text)).toEqual(['hello there'])
    expect(faladas[0].lang).toBe('en-GB')
    // O prazo máximo resolve a promessa mesmo se o navegador não avisar.
    await vi.advanceTimersByTimeAsync(prazoDaFala('hello there', 0.95) + 10)
    await expect(pedida).resolves.toBeUndefined()
  })

  it('e a espera dos 40ms só existe depois de um cancelamento que cancelou', async () => {
    falando = false
    void speak('sem espera', 'en-US', null)
    expect(faladas.length).toBe(1)
    // O cancel() é chamado de qualquer jeito — é ele que vira a página do
    // contador — mas sem nada falando não há 40ms de buraco.
    expect(cancelamentos).toBe(1)
  })
})
