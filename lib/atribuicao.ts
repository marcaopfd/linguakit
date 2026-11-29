import { assinaturaValendo, type AlunoComPlano } from './plano'
import { comoTexto, type Origem } from './origem'

/**
 * Quanto cada origem trouxe.
 *
 * A única pergunta que importa com orçamento apertado não é "quantos cliques"
 * nem "quantas visitas" — é QUANTOS PAGARAM, por origem. Cadastro grátis é
 * barato e engana: uma campanha pode trazer trezentas pessoas que nunca
 * abrem o curso, e outra trazer trinta das quais cinco assinam.
 *
 * Por isso aqui saem as duas colunas juntas, e a de assinantes vem primeiro
 * na ordenação. Taxa de conversão sem o número absoluto também engana: uma
 * origem com 1 de 1 tem 100%, e não quer dizer nada — então o número bruto
 * anda sempre ao lado.
 */

export type LinhaDeOrigem = {
  /** "meta · morar-fora-01 · video-dublin", ou "direto". */
  rotulo: string
  origem: string | null
  campanha: string | null
  conteudo: string | null
  cadastros: number
  assinantes: number
  /** 0 a 100, arredondado. */
  conversao: number
}

export type AlunoParaAtribuir = Origem & AlunoComPlano

/**
 * Agrupa por origem + campanha + criativo.
 *
 * Os três juntos, e não só a origem: a decisão que se toma com R$ 30 por dia
 * é "qual CRIATIVO desligar", e para isso "meta" sozinho não serve de nada.
 */
export function porOrigem(
  alunos: readonly AlunoParaAtribuir[],
  agora: Date = new Date(),
): LinhaDeOrigem[] {
  const mapa = new Map<string, LinhaDeOrigem>()

  for (const aluno of alunos) {
    const chave = [aluno.origem ?? '', aluno.campanha ?? '', aluno.conteudo ?? ''].join('\u0000')
    let linha = mapa.get(chave)
    if (!linha) {
      linha = {
        rotulo: comoTexto(aluno),
        origem: aluno.origem ?? null,
        campanha: aluno.campanha ?? null,
        conteudo: aluno.conteudo ?? null,
        cadastros: 0,
        assinantes: 0,
        conversao: 0,
      }
      mapa.set(chave, linha)
    }
    linha.cadastros++
    if (assinaturaValendo(aluno, agora)) linha.assinantes++
  }

  const linhas = [...mapa.values()]
  for (const l of linhas) {
    l.conversao = l.cadastros > 0 ? Math.round((l.assinantes / l.cadastros) * 100) : 0
  }

  // Quem trouxe mais gente que paga primeiro; empate decide por cadastros.
  // "direto" cai para o fim mesmo quando é grande: ele é o resto, não um
  // canal, e deixá-lo no topo esconderia as campanhas de verdade.
  return linhas.sort((a, b) => {
    const aDireto = a.origem === null
    const bDireto = b.origem === null
    if (aDireto !== bDireto) return aDireto ? 1 : -1
    if (b.assinantes !== a.assinantes) return b.assinantes - a.assinantes
    return b.cadastros - a.cadastros
  })
}

/** O total, para a linha de rodapé da tabela. */
export function totais(linhas: readonly LinhaDeOrigem[]): {
  cadastros: number
  assinantes: number
  conversao: number
} {
  const cadastros = linhas.reduce((n, l) => n + l.cadastros, 0)
  const assinantes = linhas.reduce((n, l) => n + l.assinantes, 0)
  return {
    cadastros,
    assinantes,
    conversao: cadastros > 0 ? Math.round((assinantes / cadastros) * 100) : 0,
  }
}
