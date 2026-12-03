/**
 * A forma dos números do produto, sem os números.
 *
 * ESTE ARQUIVO VAI PARA O NAVEGADOR. `lib/numeros.ts` conta varrendo as
 * trilhas e as músicas inteiras — é um módulo de servidor, e um componente
 * de cliente que o importasse levaria o conteúdo pago junto. Era o que
 * `ConviteAssinatura` fazia.
 */

export type NumerosDoProduto = {
  /** Trilhas com conteúdo escrito (as "em breve" não entram). */
  trilhas: number
  modulos: number
  licoes: number
  /** Frases en/pt escritas à mão, com a armadilha quando há uma. */
  frases: number
  /** Exercícios de prática dentro das lições de trilha. */
  exercicios: number
  /** Conversas com personagem, sem IA. */
  conversas: number
  musicas: number
}
