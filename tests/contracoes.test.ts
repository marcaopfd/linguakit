import { describe, expect, it } from 'vitest'
import { buildDrill, conferirTexto, isCorrect, type DrillItem } from '@/lib/drill'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { TRILHAS } from '@/lib/trilhas'

/**
 * O avaliador de texto reprovava quem acertou.
 *
 * Dois defeitos somados, medidos no conteúdo de verdade antes de consertar:
 * 74 respostas digitadas recusavam a grafia sem apóstrofo, e 58 recusavam a
 * contração escrita por extenso. São 132 lugares onde a pessoa escrevia
 * inglês correto, o site dizia que estava errado, e ainda mandava o item para
 * "seus erros" — para ela errar de novo amanhã a mesma coisa que acertou.
 */

const item = (p: Partial<DrillItem>): DrillItem =>
  ({ key: 'k', type: 't', instruction: 'i', question: 'q', expected: '', ...p })

describe('o apóstrofo não pode reprovar ninguém', () => {
  it('escrever sem apóstrofo vale', () => {
    // Num teclado de celular o apóstrofo é um toque a mais. Era o defeito:
    // ele caía na regra geral de pontuação, que troca por ESPAÇO, então
    // "I'm" virava "i m" e "Im" virava "im".
    expect(conferirTexto('Im late', "I'm late")).not.toBe('errado')
    expect(conferirTexto('Id like a coffee', "I'd like a coffee")).not.toBe('errado')
    expect(conferirTexto('its twelve oclock', "It's twelve o'clock.")).not.toBe('errado')
  })

  it('vale também no ditado', () => {
    // Digitar "Id" por "I'd" é o teclado, não o ouvido.
    const ditado = item({ expected: "I'd like a cup of tea.", audio: { text: '', isQuestion: true } })
    expect(isCorrect(ditado, 'Id like a cup of tea')).toBe(true)
  })

  it('o apóstrofo curvo conta como o reto', () => {
    // É o que o teclado do iPhone escreve sozinho.
    expect(conferirTexto('I’m late', "I'm late")).not.toBe('errado')
  })
})

describe('a contração escrita por extenso', () => {
  it('vale em tradução e em "escreva em inglês"', () => {
    // "Eu queria um café" → "I would like a coffee" é inglês correto.
    expect(conferirTexto('I would like a coffee', "I'd like a coffee")).not.toBe('errado')
    expect(conferirTexto('It is twelve o\'clock', "It's twelve o'clock")).not.toBe('errado')
    expect(conferirTexto('What is the weather like?', "What's the weather like?")).not.toBe('errado')
    expect(conferirTexto('I do not know', "I don't know")).not.toBe('errado')
    expect(conferirTexto('I cannot go', "I can't go")).not.toBe('errado')
  })

  it('vale nos dois sentidos', () => {
    // O gabarito pode estar por extenso e a pessoa responder contraído.
    expect(conferirTexto("I'm ready", 'I am ready')).not.toBe('errado')
    expect(conferirTexto("we're late", 'we are late')).not.toBe('errado')
  })

  it('NÃO vale no ditado, e é de propósito', () => {
    /**
     * O ditado pede "escreva o que você ouviu". Ouvir "I'd" e escrever "I
     * would" não é escrever o que se ouviu — é justamente a diferença que o
     * exercício treina. Aceitar as duas apagaria o único lugar do curso onde
     * a contração é a matéria.
     */
    const ditado = item({ expected: "I'd like a cup of tea.", audio: { text: '', isQuestion: true } })
    expect(isCorrect(ditado, 'I would like a cup of tea')).toBe(false)
    expect(isCorrect(ditado, "I'd like a cup of tea")).toBe(true)
  })

  it('"were" no passado continua sendo "were"', () => {
    /**
     * A armadilha desta correção, e a razão de a contração ser aberta ANTES
     * de o apóstrofo cair: com o apóstrofo fora primeiro, "we're" vira
     * "were" — palavra de verdade, no passado — e abrir "were" para "we are"
     * estragaria toda frase no passado do curso.
     */
    expect(conferirTexto('they are late', 'they were late')).toBe('errado')
    expect(conferirTexto('we are at home', 'we were at home')).toBe('errado')
  })

  it('não virou um avaliador que aceita tudo', () => {
    expect(conferirTexto('I am happy', "I'm sad")).toBe('errado')
    expect(conferirTexto('I would like a coffee please now', "I'd like a coffee")).toBe('errado')
    expect(conferirTexto('', "I'm late")).toBe('errado')
  })

  it('o acento continua sendo perdoado, e sinalizado', () => {
    // A régua antiga não pode ter sido perdida no caminho.
    expect(conferirTexto('esta e minha avo', 'Esta é minha avó.')).toBe('sem-acento')
  })
})

describe('no conteúdo de verdade, ninguém mais é reprovado por isso', () => {
  const digitados: DrillItem[] = []
  for (const [curso, mods] of [['pt', MODULES], ['en', EN_MODULES]] as const) {
    for (const m of mods) {
      for (const u of m.units) {
        for (const i of buildDrill(u, { lang: curso, seed: 'semente-fixa' })) {
          if (!i.options?.length) digitados.push(i)
        }
      }
    }
  }
  for (const t of TRILHAS) {
    for (const m of t.modulos) for (const l of m.licoes) for (const b of l.blocos) {
      if (b.tipo === 'pratica') for (const i of b.itens) if (!i.options?.length) digitados.push(i)
    }
  }

  it('há material suficiente para a medida valer', () => {
    expect(digitados.length).toBeGreaterThan(2000)
  })

  it('toda resposta com apóstrofo aceita a grafia sem ele', () => {
    const ruins = digitados
      .filter(i => /['’]/.test(i.expected))
      .filter(i => !isCorrect(i, i.expected.replace(/['’]/g, '')))
      .map(i => i.expected)
    expect(ruins).toEqual([])
  })

  it('fora do ditado, toda contração aceita a forma por extenso', () => {
    const abrir = (s: string) => s
      .replace(/\bI'd\b/g, 'I would').replace(/\bIt's\b/gi, 'it is')
      .replace(/\bI'm\b/g, 'I am').replace(/\bdon't\b/gi, 'do not')
      .replace(/\bWhat's\b/gi, 'what is').replace(/\bcan't\b/gi, 'cannot')
    const ruins = digitados
      .filter(i => !i.audio?.isQuestion && abrir(i.expected) !== i.expected)
      .filter(i => !isCorrect(i, abrir(i.expected)))
      .map(i => i.expected)
    expect(ruins).toEqual([])
  })
})
