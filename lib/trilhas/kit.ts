/*
 * O Kit de Bolso: as frases que o aluno leva impressas. É produto pago, e por
 * isso `server-only` — um `import` deste arquivo de um componente de cliente
 * mandaria o kit inteiro para o navegador de quem não comprou.
 *
 * O teste tests/paywall-no-bundle.test.ts já conferia que nenhum componente
 * de cliente importa `@/lib/trilhas/kit`. Isso pega o import DIRETO; a marca
 * aqui é o que quebra o build quando ele chega por uma cadeia de três
 * arquivos.
 */
import 'server-only'

import type { Frase, Trilha } from './tipos'

/**
 * O Kit de bolso: as frases da trilha que valem estar no celular sem internet.
 *
 * Não são todas. Uma lista de cento e trinta frases não se consulta no balcão
 * da imigração com fila atrás — e o kit existe exatamente para esse momento.
 * A ordem de prioridade é essa:
 *
 *   1. As frases com armadilha, porque são as que a pessoa erra sob pressão
 *      ("I want discount", "I was stolen", "I am with pain").
 *   2. A primeira frase de cada lição, que é a que abre a conversa.
 *   3. O resto, até dar cinquenta.
 *
 * Fica na ordem da viagem — aeroporto primeiro, polícia por último — porque é
 * assim que a pessoa vai precisar delas.
 */

export type GrupoDoKit = {
  modulo: string
  emoji: string
  frases: Frase[]
}

export const TAMANHO_DO_KIT = 50

/**
 * O kit de UM momento: o recorte, não o caderno.
 *
 * O kit inteiro tem cinquenta frases e sete páginas A5, e isso serve para
 * guardar no celular antes de viajar. Não serve no balcão da imigração com
 * fila atrás: ali a pessoa precisa das frases DAQUELE momento, e passar por
 * sete páginas para achar as catorze do aeroporto é o problema.
 *
 * Vinte é o teto, não a meta: hoje nenhum módulo chega lá (o maior tem
 * catorze), então na prática a folha é "este módulo inteiro". O teto existe
 * para o dia em que um módulo crescer e o recorte deixar de recortar.
 *
 * O que ele NÃO é: uma página. Medido antes de prometer — numa A5 cabem
 * quatro frases por página, e em A4, oito. A tela diz "só as frases deste
 * momento", que é o que o recorte faz de verdade.
 */
export const TAMANHO_DO_MOMENTO = 20

/**
 * As frases do kit.
 *
 * Com `moduloId`, só as daquele módulo — e a mesma régua de prioridade vale
 * dentro dele: armadilha primeiro, depois a frase que abre cada lição. O
 * momento não é um recorte do kit de cinquenta; é a mesma escolha aplicada a
 * um pedaço, porque recortar o kit pronto deixaria de fora armadilhas que
 * perderam vaga para outro módulo.
 */
export function frasesDoKit(trilha: Trilha, limite = TAMANHO_DO_KIT, moduloId?: string): GrupoDoKit[] {
  const escolhidas = new Set<string>()
  const candidatas: { moduloId: string; frase: Frase; prioridade: number }[] = []

  const modulos = moduloId
    ? trilha.modulos.filter(m => m.id === moduloId)
    : trilha.modulos

  for (const modulo of modulos) {
    for (const licao of modulo.licoes) {
      for (const bloco of licao.blocos) {
        if (bloco.tipo !== 'frases') continue
        bloco.frases.forEach((frase, i) => {
          candidatas.push({
            moduloId: modulo.id,
            frase,
            prioridade: frase.armadilha ? 0 : i === 0 ? 1 : 2,
          })
        })
      }
    }
  }

  // Estável: dentro da mesma prioridade, a ordem da viagem é mantida.
  const ordenadas = candidatas
    .map((c, i) => ({ ...c, i }))
    .sort((a, b) => a.prioridade - b.prioridade || a.i - b.i)

  /*
   * Tira as repetidas ANTES de cortar em cinquenta, e não depois.
   *
   * A mesma frase aparece em mais de uma lição de propósito — "How much is
   * it?" serve na loja e na barganha. Na ordem antiga, as duas cópias
   * ocupavam duas das cinquenta vagas e uma delas era descartada em
   * seguida: o kit prometia cinquenta frases e entregava quarenta e nove.
   *
   * Hoje nenhuma das duas trilhas repete nada dentro do corte, então isto
   * não muda nenhum arquivo agora — e é justamente por isso que vale
   * arrumar: a próxima frase repetida entraria calada.
   */
  const porModulo = new Map<string, Frase[]>()
  for (const { moduloId, frase } of ordenadas) {
    if (escolhidas.size >= limite) break
    const chave = frase.en.toLowerCase()
    if (escolhidas.has(chave)) continue
    escolhidas.add(chave)
    porModulo.set(moduloId, [...(porModulo.get(moduloId) ?? []), frase])
  }

  // De volta à ordem dos módulos, que é a ordem da viagem.
  return modulos
    .filter(m => porModulo.has(m.id))
    .map(m => ({ modulo: m.nome, emoji: m.emoji, frases: porModulo.get(m.id)! }))
}

/** Quantas frases o kit traz de verdade, depois de tirar as repetidas. */
export function tamanhoDoKit(trilha: Trilha): number {
  return frasesDoKit(trilha).reduce((n, g) => n + g.frases.length, 0)
}

/** As frases do momento de um módulo. Vazio quando aquele módulo não tem. */
export function frasesDoMomento(trilha: Trilha, moduloId: string): Frase[] {
  const grupos = frasesDoKit(trilha, TAMANHO_DO_MOMENTO, moduloId)
  return grupos[0]?.frases ?? []
}
