import { describe, expect, it } from 'vitest'
import { EN_MODULES } from '@/lib/curriculum-en'
import { EN_EASY, EN_HARD, EN_MEDIUM } from '@/lib/word-list-en'
import type { Unit } from '@/lib/curriculum'

/**
 * O curso de inglês é britânico, e só.
 *
 * Por que isto é um teste e não uma preferência: a resposta digitada é
 * comparada letra a letra. Quando a mesma unidade ensinava "apartment" no
 * vocabulário e exigia "flat" na tradução — e pedia "neighbor" num exercício
 * e "neighbour" no outro —, o aluno errava escrevesse como escrevesse. Eram
 * dezesseis pares convivendo no curso: colour/color, centre/center,
 * organise/organize, cancelled/canceled, football/soccer, mum/mom…
 *
 * Duas unidades ficam de fora porque a diferença é o ASSUNTO delas:
 * "Sociolinguistics" (c2/u2), que ensina lift/elevator e flat/apartment, e
 * "American Culture & Slang" (b2/u6), que ensina gonna, wanna e o inglês
 * falado nos Estados Unidos.
 */

/** As unidades cujo conteúdo é, de propósito, inglês americano. */
const SOBRE_O_AMERICANO = new Set(['Sociolinguistics', 'American Culture & Slang'])

/** Forma americana → a britânica que o curso usa. */
const AMERICANO: Record<string, string> = {
  color: 'colour', colors: 'colours', favorite: 'favourite',
  neighbor: 'neighbour', neighbors: 'neighbours', neighborhood: 'neighbourhood',
  center: 'centre', realize: 'realise', realized: 'realised',
  organize: 'organise', organized: 'organised', apologize: 'apologise',
  apologized: 'apologised', analyze: 'analyse', customize: 'customise',
  traveling: 'travelling', traveled: 'travelled', canceled: 'cancelled',
  apartment: 'flat', apartments: 'flats', elevator: 'lift',
  soccer: 'football', vacation: 'holiday', vacations: 'holidays',
  truck: 'lorry', mom: 'mum', subway: 'underground',
  theater: 'theatre', gray: 'grey', downtown: 'in the city centre',
  roommate: 'flatmate',
}

/**
 * Só o que está EM INGLÊS.
 *
 * Nos dois currículos o campo `pt` guarda o idioma-alvo, então aqui ele é o
 * inglês e `en` é a tradução para o aluno. Instrução, nota, cultura e `sub`
 * são escritos em português e ficam de fora — a nota de cultura de `a1/u4`
 * fala de 'mom' de propósito, para contrastar com 'mum'.
 */
function inglesDaUnidade(u: Unit): string[] {
  const fora: string[] = [u.title]
  for (const v of [...(u.vocabulary ?? []), ...(u.extraVocab ?? [])]) fora.push(v.pt, v.ex)
  for (const g of [...(u.grammar?.examples ?? []), ...(u.grammar?.extendedExamples ?? [])]) fora.push(g.pt)
  for (const l of u.dialogue?.lines ?? []) fora.push(l.pt)
  for (const b of [...(u.exercises ?? []), ...(u.extraExercises ?? [])])
    for (const it of b.items) {
      fora.push(it.q)
      if (Array.isArray(it.opts)) fora.push(...it.opts)
      if (typeof it.ans === 'string') fora.push(it.ans)
    }
  for (const m of u.commonMistakes ?? []) fora.push(m.wrong, m.correct)
  return fora.filter(Boolean)
}

describe('o inglês do curso é britânico', () => {
  it('não mistura as duas variedades', () => {
    const achados: string[] = []
    for (const m of EN_MODULES) for (const [ui, u] of m.units.entries()) {
      if (SOBRE_O_AMERICANO.has(u.title)) continue
      for (const texto of inglesDaUnidade(u))
        for (const [us, br] of Object.entries(AMERICANO))
          if (new RegExp(`\\b${us}\\b`, 'i').test(texto))
            achados.push(`${m.id}/u${ui + 1} "${u.title}": "${us}" → use "${br}"  em: ${texto}`)
    }
    expect(achados, `\n${achados.join('\n')}\n`).toEqual([])
  })

  it('deixa em paz as unidades que ensinam a diferença', () => {
    // Sem isto, o teste acima "limparia" justamente o conteúdo que existe
    // para mostrar os dois lados.
    const titulos = EN_MODULES.flatMap(m => m.units.map(u => u.title))
    for (const nome of SOBRE_O_AMERICANO) expect(titulos, nome).toContain(nome)

    const socio = EN_MODULES.flatMap(m => m.units).find(u => u.title === 'Sociolinguistics')!
    const texto = inglesDaUnidade(socio).join(' ')
    expect(texto).toMatch(/\belevator\b/i)
    expect(texto).toMatch(/\bapartment\b/i)
  })
})

describe('a Palavra do Dia obedece à mesma régua', () => {
  it('não usa como RESPOSTA uma grafia que o curso corrige', () => {
    /*
     * Esta lista era código morto: a Palavra do Dia era portuguesa para todo
     * mundo, e ninguém nunca digitou uma resposta inglesa. Agora digita, e a
     * comparação é letra a letra — o aluno que aprendeu "colour" na unidade
     * não pode ser obrigado a acertar "color" no jogo da mesma tela.
     *
     * A forma britânica tem seis letras, então não havia como trocar: color,
     * honor, ardor, arbor, furor e truck saíram das respostas. Continuam
     * valendo como chute, que é outra lista (lib/word-dictionary-en.ts).
     */
    const respostas = [...EN_EASY, ...EN_MEDIUM, ...EN_HARD]
    const achados = respostas
      .filter(w => w in AMERICANO)
      .map(w => `"${w}" é a forma americana de "${AMERICANO[w]}"`)
    expect(achados, `\n${achados.join('\n')}\n`).toEqual([])
  })

  it('também não usa as terminações -or que o britânico escreve -our', () => {
    // Estas não entram no mapa de cima porque a forma britânica tem seis
    // letras e jamais poderia aparecer no currículo como par de cinco.
    const SO_AMERICANAS = ['ardor', 'arbor', 'honor', 'furor', 'labor', 'rigor', 'valor']
    const respostas = new Set<string>([...EN_EASY, ...EN_MEDIUM, ...EN_HARD])
    const achados = SO_AMERICANAS.filter(w => respostas.has(w))
    expect(achados, achados.join(', ')).toEqual([])
  })
})
