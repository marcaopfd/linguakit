import { describe, expect, it } from 'vitest'
import { generatedActivities } from '@/lib/activities'
import { MODULES, type Unit } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { buildDrill, type DrillItem } from '@/lib/drill'

/**
 * A MESMA UNIDADE NÃO PEDE A MESMA COISA DO MESMO JEITO DUAS VEZES.
 *
 * A prática de uma unidade é metade escrita à mão e metade gerada do próprio
 * conteúdo dela (lib/activities.ts). As duas metades tiram as frases do MESMO
 * lugar — o vocabulário e os exemplos de gramática —, e o gerador não sabia o
 * que a unidade já pergunta.
 *
 * Medido sobre os 4.234 itens dos dois currículos: 71 perguntas aparecem duas
 * vezes dentro da mesma unidade, e 67 delas são de propósito — a mesma frase
 * em ESCOLHER e depois em DIGITAR é o item voltando mais difícil. As outras 4
 * eram a mesma frase na mesma forma de resposta, uma escrita à mão e uma
 * gerada:
 *
 *   en/b1/u3   "Eu discordo dessa ideia."          x2-2 + gt2
 *   en/b1/u9   "De repente, as luzes se apagaram." x2-2 + gt1
 *   pt/a1/u11  "My throat hurts."                  c0-1 + gs1
 *   pt/a1/u11  "I have a fever."                   x2-0 + gt2
 *
 * O que vale é a FORMA, não o rótulo: "Tradução: Eu discordo dessa ideia" e
 * "Escreva em português: Eu discordo dessa ideia" têm títulos diferentes e são
 * a mesma tarefa para quem estuda — ler a frase e digitar.
 *
 * Este teste vale mais pelas unidades futuras que pelas quatro: o conteúdo
 * cresce por script, e isto cresceria com ele.
 */

/** Como o aluno responde: é isto que define se duas perguntas são a mesma tarefa. */
function forma(item: DrillItem): string {
  if (item.options) return 'escolha'
  if (item.kind === 'order') return 'ordenar'
  if (item.kind === 'pares') return 'pares'
  return 'digitada'
}

type Unidade = { onde: string; itens: DrillItem[] }

const unidades: Unidade[] = [
  ['en', EN_MODULES, 'pt-BR'] as const,
  ['pt', MODULES, 'en-US'] as const,
].flatMap(([curso, mods, lang]) =>
  mods.flatMap(mod => mod.units.map((u, i) => ({
    onde: `${curso}/${mod.id}/u${i + 1}`,
    itens: buildDrill(u, { lang, seed: `${mod.id}-${i}` }),
  }))),
)

describe('nenhuma unidade repete a pergunta na mesma forma', () => {
  it('a varredura monta a prática de todas as unidades', () => {
    expect(unidades.length).toBeGreaterThan(80)
    expect(unidades.reduce((n, u) => n + u.itens.length, 0)).toBeGreaterThan(4000)
    // Toda unidade tem prática. Uma unidade vazia aqui tiraria as repetições
    // dela da conta em silêncio — a armadilha do -1, de outro jeito.
    expect(unidades.filter(u => u.itens.length === 0).map(u => u.onde)).toEqual([])
  })

  it('nenhuma pergunta aparece duas vezes na mesma forma de resposta', () => {
    const repetidas: string[] = []

    for (const { onde, itens } of unidades) {
      const vistas = new Map<string, DrillItem[]>()
      for (const item of itens) {
        const pergunta = (item.question ?? '').trim().toLowerCase()
        /*
         * Item sem pergunta escrita fica fora: em "conserte o erro" e "monte a
         * frase" o enunciado é a frase errada ou as peças, não um campo
         * `question`. Juntá-los pela pergunta vazia dava 100 falsos positivos
         * — todos os itens dessas duas atividades, em todas as unidades.
         */
        if (!pergunta) continue
        const chave = `${forma(item)}|${pergunta}`
        vistas.set(chave, [...(vistas.get(chave) ?? []), item])
      }

      for (const [chave, grupo] of vistas) {
        if (grupo.length < 2) continue
        repetidas.push(`${onde}  ${grupo.map(i => i.key).join(' + ')}  ${chave}`)
      }
    }

    expect(repetidas).toEqual([])
  })

  /*
   * A VARREDURA DE CIMA NÃO BASTA, E DESCOBRI ISSO MEDINDO.
   *
   * Apagar a guarda do `writeIt` deixa o currículo com ZERO repetições
   * mesmo assim — não porque a regra seja desnecessária, mas porque pular um
   * candidato no `sayIt` deixa de consumir o sorteio daquele item e
   * reembaralha tudo o que vem depois. As quatro repetições desaparecem por
   * sorte do sorteio, não por regra.
   *
   * Teste que passa por sorte não protege nada. Estes dois chamam o gerador
   * com uma unidade montada aqui e uma lista de "já perguntados" escolhida
   * para colidir: aí a guarda é a única coisa entre a colisão e o resultado.
   */
  describe('o gerador olha o que a unidade já pergunta', () => {
    const unidade = {
      vocabulary: [
        { pt: 'a regra', en: 'rule', ex: 'Essa é a regra da casa.', exEn: 'That is the house rule.' },
        { pt: 'o prazo', en: 'deadline', ex: 'O prazo termina amanhã.', exEn: 'The deadline is tomorrow.' },
        { pt: 'o dever', en: 'duty', ex: 'Cumprir o dever é importante.', exEn: 'Doing your duty matters.' },
      ],
      grammar: {
        title: 'Deve', explain: '', structure: '',
        examples: [
          { pt: 'Você deve chegar na hora.', en: 'You must arrive on time.' },
          { pt: 'Eu tenho que trabalhar hoje.', en: 'I have to work today.' },
        ],
        extendedExamples: [],
      },
      exercises: [],
    } as unknown as Unit

    /** O que o gerador produziria sem saber de nada. */
    const semSaber = generatedActivities(unidade, 'pt-BR', 'a1-0')

    const perguntas = (itens: DrillItem[], qual: string) =>
      itens.filter(i => forma(i) === qual).map(i => (i.question ?? '').trim().toLowerCase())

    it('a unidade de teste gera as duas formas, senão não há o que medir', () => {
      expect(perguntas(semSaber, 'digitada').length).toBeGreaterThan(0)
      expect(perguntas(semSaber, 'escolha').length).toBeGreaterThan(0)
    })

    it('não repete, DIGITANDO, o que já é pedido digitando', () => {
      const alvo = perguntas(semSaber, 'digitada')[0]
      const jaEscrito = [{ key: 'x0-0', question: alvo, expected: 'qualquer' }] as DrillItem[]

      const agora = generatedActivities(unidade, 'pt-BR', 'a1-0', jaEscrito)
      expect(perguntas(agora, 'digitada')).not.toContain(alvo)
    })

    it('não repete, ESCOLHENDO, o que já é pedido escolhendo', () => {
      const alvo = perguntas(semSaber, 'escolha')[0]
      const jaEscrito = [
        { key: 'c0-0', question: alvo, expected: 'qualquer', options: ['a', 'b'], answerIndex: 0 },
      ] as DrillItem[]

      const agora = generatedActivities(unidade, 'pt-BR', 'a1-0', jaEscrito)
      expect(perguntas(agora, 'escolha')).not.toContain(alvo)
    })

    it('um item escrito SEM pergunta não apaga as atividades sem pergunta', () => {
      /*
       * "Monte a frase" e "conserte o erro" não têm campo `question`: o
       * enunciado deles são as peças ou a frase errada. São 6 itens por
       * unidade, em todas elas.
       *
       * Se a chave de comparação aceitasse pergunta vazia, bastaria UM
       * exercício escrito à mão sem pergunta para o conjunto conter a chave
       * vazia — e aí essas duas atividades desapareceriam do curso inteiro, em
       * silêncio. Hoje nenhum item escrito tem pergunta vazia, o que torna o
       * estrago invisível à varredura; este caso é o que o torna visível.
       */
      const semPergunta = (itens: DrillItem[]) =>
        itens.filter(i => !(i.question ?? '').trim()).length

      const antes = semPergunta(semSaber)
      expect(antes, 'a unidade de teste tem de gerar itens sem pergunta').toBeGreaterThan(0)

      const escritoVazio = [{ key: 'x0-0', question: '', expected: 'qualquer' }] as DrillItem[]
      expect(semPergunta(generatedActivities(unidade, 'pt-BR', 'a1-0', escritoVazio))).toBe(antes)
    })

    it('mas uma pergunta DIGITADA à mão não tira a versão de ESCOLHER', () => {
      /*
       * O outro lado, e é a parte que faz a regra valer a pena: 67 das 71
       * repetições são a mesma frase em formas diferentes, de propósito — o
       * item volta mais difícil. Um conserto que olhasse só a frase, e não a
       * forma, apagaria essas 67 e a varredura de cima passaria igual.
       */
      const alvo = perguntas(semSaber, 'escolha')[0]
      const jaEscrito = [{ key: 'x0-0', question: alvo, expected: 'qualquer' }] as DrillItem[]

      const agora = generatedActivities(unidade, 'pt-BR', 'a1-0', jaEscrito)
      expect(perguntas(agora, 'escolha')).toContain(alvo)
    })
  })

  it('e a mesma frase em formas DIFERENTES continua existindo, que é de propósito', () => {
    // O outro lado da regra. Se um conserto exagerado tirasse também estas, a
    // prática perderia a parte que faz o item voltar mais difícil — e o teste
    // de cima passaria igual.
    let cruzadas = 0
    for (const { itens } of unidades) {
      const porPergunta = new Map<string, Set<string>>()
      for (const item of itens) {
        const pergunta = (item.question ?? '').trim().toLowerCase()
        if (!pergunta) continue
        porPergunta.set(pergunta, (porPergunta.get(pergunta) ?? new Set()).add(forma(item)))
      }
      for (const formas of porPergunta.values()) if (formas.size > 1) cruzadas++
    }
    expect(cruzadas).toBeGreaterThan(40)
  })
})
