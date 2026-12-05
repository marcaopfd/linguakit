/**
 * As regras de uma simulação, sem as simulações.
 *
 * ESTE ARQUIVO VAI PARA O NAVEGADOR. O que mora aqui são os tipos e as
 * quatro funções que calculam a nota — nada que um aluno não possa ver.
 *
 * A divisão existe porque `simulacoes.ts` guarda as conversas escritas, que
 * são produto pago, e um `import` num componente `'use client'` empacota o
 * módulo inteiro no JavaScript público. Era o que acontecia: o `simulador`
 * importava `simulacaoPorId` e levava junto as seis conversas, com todas as
 * respostas do vendedor, para dentro do navegador de quem não pagou.
 *
 * As funções aqui recebem a `Simulacao` como argumento. Quem tem direito a
 * ela recebe o objeto do servidor; quem não tem, não recebe nada — e estas
 * funções continuam servindo, porque não sabem de onde o objeto veio.
 */

export type Opcao = {
  en: string
  pt: string
  /** Quanto esta jogada tira do preço. Zero quando não funciona. */
  corta: number
  /** O nome da estratégia, para a tela do fim. */
  estrategia?: string
  /** O que o vendedor responde. */
  resposta: string
  respostaPt: string
  /** Como teria soado melhor, quando a escolha foi fraca. */
  melhor?: string
  /** Fecha o negócio pelo preço que estiver na mesa. */
  fecha?: boolean
  /** O "walk away": sair andando. Ele chama de volta com o melhor preço. */
  saiEmbora?: boolean
}

export type Turno = {
  /** O que o vendedor diz antes de o aluno escolher. */
  fala: string
  falaPt: string
  opcoes: Opcao[]
}

export type Simulacao = {
  id: string
  personagem: string
  papel: string
  /** O que o aluno tem de conseguir, em português. */
  missao: string
  /**
   * Como esta conversa se mede.
   *
   * Barganha, táxi, aluguel e salário têm um número na mesa e o placar é esse
   * número. Uma entrevista de cozinha não tem: o que se mede ali é quantas
   * jogadas certas a pessoa fez — falar da experiência, perguntar do horário,
   * dizer que pode começar já. As duas conversas usam o mesmo motor; só o
   * placar muda.
   */
  placar?: 'preco' | 'missao'
  /** Quantas jogadas certas a missão pede. Só para placar de missão. */
  precisaDe?: number
  /**
   * A conversa que abre sem plano — uma só, a degustação.
   *
   * Existe pelo mesmo motivo do módulo 1 e da música livre: a simulação é a
   * parte do produto que não dá para explicar por escrito. "Conversa com
   * personagem e placar" não quer dizer nada até a pessoa ser respondida por
   * alguém que não aceita o primeiro preço. Quem não experimentou isso não
   * tem como querer as outras dez.
   */
  livre?: boolean
  precoInicial: number
  /** Abaixo disto ele não vende, aconteça o que acontecer. */
  precoMinimo: number
  meta: number
  moeda: string
  turnos: Turno[]
}

/** Conversa medida em jogadas certas, não em dinheiro. */
export function ehMissao(sim: Simulacao): boolean {
  return sim.placar === 'missao'
}

/**
 * A nota de uma conversa de missão: quantas estratégias o aluno usou contra
 * quantas a missão pedia.
 */
export function estrelasPorEstrategia(sim: Simulacao, usadas: number): number {
  const precisa = sim.precisaDe ?? sim.turnos.length
  if (usadas >= precisa) return 3
  if (usadas >= Math.ceil(precisa / 2)) return 2
  return 1
}

/** O preço nunca passa do mínimo do vendedor, por mais bem que o aluno jogue. */
export function precoApos(sim: Simulacao, cortes: number[]): number {
  const bruto = cortes.reduce((p, c) => p - c, sim.precoInicial)
  return Math.max(sim.precoMinimo, bruto)
}

/**
 * Quantas estrelas o aluno levou: bater a meta vale duas, chegar ao fundo do
 * vendedor vale três.
 *
 * A folga para a terceira estrela é proporcional ao tamanho da negociação, e
 * não um valor fixo. Com os vinte fixos de antes, quem jogasse MAL numa
 * conversa de dezesseis libras de diferença levava três estrelas — a folga
 * era maior que a negociação inteira.
 */
export function estrelas(sim: Simulacao, preco: number): number {
  const folga = (sim.precoInicial - sim.precoMinimo) * 0.1
  if (preco <= sim.precoMinimo + folga) return 3
  if (preco <= sim.meta) return 2
  return 1
}
