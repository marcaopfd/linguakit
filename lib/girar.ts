/**
 * Onde a alternativa certa aparece na tela.
 *
 * O conteúdo foi escrito item por item, e a resposta certa acabou caindo
 * quase sempre no mesmo lugar. Medido antes do conserto:
 *
 *   - teste de nivelamento (pt): a certa era a SEGUNDA em 22 das 30
 *     questões. Clicar trinta vezes na segunda opção devolvia C2;
 *   - músicas: resposta no índice 0 em 80 de 80 perguntas — e as músicas
 *     são conteúdo pago;
 *   - trilhas: índice 0 em 75 dos 85 itens de prática, nunca 2 nem 3;
 *   - currículo: a quarta alternativa era a certa em 6% dos itens do inglês,
 *     e vinte blocos tinham as cinco respostas no mesmo índice.
 *
 * Isso não é só "dá para colar". Contamina a porcentagem de acerto do aluno,
 * os pontos fracos que o professor lê e a fila de revisão espaçada, que só
 * enfileira o que foi errado.
 *
 * O conserto não mexe no conteúdo: quem escreve uma questão nova continua
 * pondo a resposta onde quiser, e a tela é que gira as alternativas. Cada
 * alternativa carrega o índice que tinha na origem, porque é esse índice que
 * a correção compara.
 *
 * O giro é DETERMINÍSTICO de propósito. Um `Math.random()` embaralharia a
 * cada render: a pessoa que volta uma seção, ou que responde na lição e
 * depois na prática, encontraria as alternativas em outra ordem.
 */

/**
 * O deslocamento de uma questão, a partir de um texto que a identifica.
 *
 * A semente inclui o TEXTO da pergunta, e não só a posição dela. A primeira
 * versão disto girava por `(bloco + passo × item)`, e aquilo ressoava com o
 * conteúdo: um bloco cujas respostas alternam 0, 2, 0, 2, 0 encontra um
 * passo que as manda todas para o mesmo lugar, recriando exatamente o
 * defeito que o giro existe para desfazer. Aconteceu duas vezes — uma com o
 * banco como estava, outra assim que uma resposta foi corrigida.
 *
 * Com o texto na semente, duas questões nunca giram igual por coincidência
 * de posição, e corrigir uma resposta não arrasta as vizinhas. FNV-1a, o
 * mesmo hash que `activities.ts` usa para semear os exercícios gerados.
 */
export function giroPorChave(chave: string, total: number): number {
  if (total <= 0) return 0
  let h = 2166136261
  for (let i = 0; i < chave.length; i++) {
    h ^= chave.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) % total
}

/** Uma alternativa como ela aparece, sabendo de onde veio. */
export type Girada<T> = { item: T; original: number }

/**
 * As alternativas na ordem em que a tela deve desenhá-las.
 *
 * Rotação, e não embaralhamento: a ordem relativa é preservada, o que importa
 * nos itens em que as alternativas formam uma sequência ("dois / três /
 * quatro"), onde um sorteio deixaria a lista com cara de erro.
 */
export function girar<T>(opcoes: readonly T[], giro: number): Girada<T>[] {
  const n = opcoes.length
  if (n === 0) return []
  const passo = ((giro % n) + n) % n
  return opcoes.map((_, i) => {
    const original = (i + passo) % n
    return { item: opcoes[original], original }
  })
}

/** Um item de um bloco, do ponto de vista do giro. */
export type ItemDoBloco = {
  /** Texto estável que identifica o item: chave + a própria pergunta. */
  chave: string
  /** Quantas alternativas ele tem. */
  total: number
  /** Onde a resposta certa está ANTES de girar. */
  certa: number
}

/**
 * Os giros de um bloco inteiro, escolhidos juntos.
 *
 * O hash sozinho não basta. Ele tira o viés na média — e ainda assim, de vez
 * em quando, manda as três respostas de um bloco para a mesma posição por
 * coincidência: num bloco de três itens com quatro alternativas isso sai uma
 * vez em dezesseis. Aconteceu duas vezes enquanto os gabaritos eram
 * corrigidos, e cada vez quebrou a build por um motivo que não era culpa de
 * quem corrigiu a questão.
 *
 * Então a propriedade passa a valer por construção: dentro de um bloco,
 * nenhuma posição recebe a resposta certa mais vezes que o necessário —
 * uma vez cada, em blocos de três itens com quatro alternativas; duas
 * vezes, em blocos de cinco. O hash continua escolhendo o ponto de partida,
 * e o giro só anda para a frente quando a posição já encheu.
 *
 * Determinístico e independente da ordem em que a tela desenha: é a ordem do
 * conteúdo que manda, e a lição e a prática leem o mesmo bloco.
 */
export function girosDoBloco(itens: readonly ItemDoBloco[]): number[] {
  const usos = new Map<number, number>()
  return itens.map(({ chave, total, certa }) => {
    if (total <= 0) return 0
    const limite = Math.ceil(itens.length / total)
    const inicio = giroPorChave(chave, total)
    for (let passo = 0; passo < total; passo++) {
      const giro = (inicio + passo) % total
      const pos = ((certa - giro) % total + total) % total
      if ((usos.get(pos) ?? 0) < limite) {
        usos.set(pos, (usos.get(pos) ?? 0) + 1)
        return giro
      }
    }
    // Não deveria acontecer — o laço acima cobre todas as posições —, mas
    // devolver o hash é melhor que devolver nada.
    return inicio
  })
}
