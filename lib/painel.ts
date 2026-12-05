/**
 * O que a lista de alunos do painel pergunta ao banco.
 *
 * Por que isto existe como módulo puro: `/api/results` lia TODOS os alunos,
 * sem `take`, com o resultado do teste e duas subconsultas de atividade por
 * aluno — e a tela recarregava sozinha a cada 30 segundos. Com cem alunos
 * ninguém nota; é uma consulta que fica mais lenta todo mês, para sempre, e
 * quem paga a conta é o navegador do professor numa página que ele deixa
 * aberta. Então a página, a busca e os filtros passam a ir ao banco.
 *
 * E a decisão de QUEM entra em cada filtro mora aqui, fora da rota, porque ela
 * é a tradução de uma regra que já existe em outro lugar — `assinaturaValendo`
 * em lib/plano.ts — e duas versões da mesma regra é como elas divergem.
 */

import type { Prisma } from '@prisma/client'
import type { AlunoComPlano } from './plano'

/** Quantos alunos por página. Cabe numa tela de rolagem sem paginar à toa. */
export const POR_PAGINA = 50

/**
 * O teto por página.
 *
 * Existe porque `limit` vem da URL, e `?limit=999999` numa consulta que carrega
 * o teste de nivelamento de cada aluno é a consulta que a paginação veio
 * consertar — com um parâmetro a mais.
 */
export const MAXIMO_POR_PAGINA = 200

export type CursoDoFiltro = 'en' | 'pt'
export type PlanoDoFiltro = 'pago' | 'free'

export type FiltroDoPainel = {
  pagina: number
  porPagina: number
  /** O que o professor digitou na busca, já limpo. Vazio quer dizer "tudo". */
  busca: string
  curso: CursoDoFiltro | null
  plano: PlanoDoFiltro | null
}

/** O teto da busca: é um campo de nome e e-mail, não um corpo de texto. */
export const LIMITE_DA_BUSCA = 120

/**
 * Lê o filtro da URL sem confiar em nada dela.
 *
 * Todo valor fora do esperado vira o padrão em vez de erro: é a lista do
 * professor, e devolver 400 porque `?page=abc` veio de um link velho seria
 * trocar uma tela que funciona por uma que não.
 */
export function lerFiltro(params: URLSearchParams): FiltroDoPainel {
  const pagina = Math.max(1, Math.floor(Number(params.get('page')) || 1))

  const pedido = Math.floor(Number(params.get('limit')) || POR_PAGINA)
  const porPagina = Math.min(MAXIMO_POR_PAGINA, Math.max(1, pedido))

  const busca = (params.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITE_DA_BUSCA)

  const curso = params.get('curso')
  const plano = params.get('plano')

  return {
    pagina,
    porPagina,
    busca,
    curso: curso === 'en' || curso === 'pt' ? curso : null,
    plano: plano === 'pago' || plano === 'free' ? plano : null,
  }
}

/** Quantos alunos pular para chegar nesta página. */
export function pularAte(f: Pick<FiltroDoPainel, 'pagina' | 'porPagina'>): number {
  return (f.pagina - 1) * f.porPagina
}

/**
 * ────────────────────────────────────────────────────────────────────────────
 * "PAGO" NO BANCO É A MESMA COISA QUE `assinaturaValendo` NA MEMÓRIA.
 *
 * `assinaturaValendo` (lib/plano.ts) é a régua do produto inteiro, e ela é uma
 * função: roda sobre um aluno que já está na memória. Filtrar por plano numa
 * lista PAGINADA não pode rodar na memória — filtrar depois de cortar a página
 * devolveria 7 alunos numa página de 50 e uma contagem errada no cabeçalho.
 * Então a mesma regra precisa existir como consulta, e a tradução é esta:
 *
 *   plano != free  E  estado != paused  E
 *   ( sem data de renovação E estado == active   OU   data no futuro )
 *
 * Linha por linha contra a função: `plan === 'free'` → falso; `paused` → falso;
 * `!renewsAt` → só `active`; com data → a data manda, qualquer que seja o
 * estado, porque quem cancelou tem até o fim do período que pagou.
 *
 * Isto foi MEDIDO, não conferido de olho: um script semeou no banco de
 * desenvolvimento os 27 cruzamentos de plano × estado × data (free/monthly/
 * annual × active/paused/canceled × sem data/passado/futuro) e comparou, aluno
 * por aluno, a resposta do banco com a de `assinaturaValendo`. As duas
 * concordaram nos 27 — inclusive no caso que surpreende, `canceled` com data no
 * futuro, que é `true` nas duas: quem cancelou tem até o fim do que pagou.
 * Mexeu numa das duas? A outra precisa ser medida de novo.
 */
export function ondeAssinaturaVale(agora: Date): Prisma.StudentWhereInput {
  return {
    plan: { not: 'free' },
    planStatus: { not: 'paused' },
    OR: [
      { renewsAt: null, planStatus: 'active' },
      { renewsAt: { gt: agora } },
    ],
  }
}

/**
 * O `where` inteiro da lista, a partir do filtro.
 *
 * "free" é o complemento exato de "pago" — `NOT` da mesma condição — e não
 * `plan: 'free'`: quem assinou e deixou vencer não é assinante, e some das duas
 * listas se cada uma tiver a sua própria definição.
 *
 * Tudo entra numa lista `AND` de pedaços, e não como chaves no mesmo objeto.
 * A primeira versão fazia `Object.assign(onde, ondeAssinaturaVale(agora))`, e
 * `ondeAssinaturaVale` TEM um `OR` — o mesmo nome de chave que a busca usa.
 * Buscar "ana" e filtrar por assinante ao mesmo tempo apagaria a busca sem
 * dizer nada: a tela traria todos os assinantes como se fossem os "ana".
 */
export function ondeDoFiltro(f: FiltroDoPainel, agora: Date = new Date()): Prisma.StudentWhereInput {
  // Tipado como o `where` do Prisma de propósito: é um objeto montado à mão, e
  // um campo escrito errado aqui não vira erro — vira filtro que não filtra.
  // (`import type` não entra no pacote do navegador.)
  const pedacos: Prisma.StudentWhereInput[] = []

  if (f.busca) {
    pedacos.push({
      OR: [
        { name: { contains: f.busca, mode: 'insensitive' } },
        { email: { contains: f.busca, mode: 'insensitive' } },
      ],
    })
  }

  // O curso mora em duas colunas: `student.course` e, para quem só fez o teste
  // e nunca abriu conta, `testResult.course`. A tela lê os dois com `??`, então
  // o filtro também — senão o aluno antigo, que tem o curso só no teste,
  // desapareceria de um filtro que ele atende.
  if (f.curso) {
    pedacos.push({
      OR: [
        { course: f.curso },
        { course: null, testResult: { course: f.curso } },
      ],
    })
  }

  if (f.plano === 'pago') pedacos.push(ondeAssinaturaVale(agora))
  if (f.plano === 'free') pedacos.push({ NOT: ondeAssinaturaVale(agora) })

  return pedacos.length ? { AND: pedacos } : {}
}

/**
 * O selo de plano que a tela mostra, em uma palavra.
 *
 * Mora aqui, e não na tela, porque a tela tinha de escolher entre repetir a
 * régua e inventar outra. "vencido" é diferente de "grátis" de propósito: quem
 * já pagou uma vez é a venda mais barata que existe (ver motivoDoBloqueio).
 */
export type SeloDoPlano = 'pago' | 'vencido' | 'pausado' | 'gratis'

export function seloDoPlano(aluno: AlunoComPlano, agora: Date = new Date()): SeloDoPlano {
  if ((aluno.plan ?? 'free') === 'free') return 'gratis'
  if ((aluno.planStatus ?? 'active') === 'paused') return 'pausado'
  if (!aluno.renewsAt) return (aluno.planStatus ?? 'active') === 'active' ? 'pago' : 'vencido'
  return new Date(aluno.renewsAt).getTime() > agora.getTime() ? 'pago' : 'vencido'
}

/** O que o selo diz na tela. Português, que é a língua do painel também. */
export const TEXTO_DO_SELO: Record<SeloDoPlano, string> = {
  pago: 'assinante',
  vencido: 'venceu',
  pausado: 'pausado',
  gratis: 'grátis',
}
