/**
 * De onde a pessoa veio.
 *
 * Isto é atribuição de PRIMEIRA PARTE: o dado fica no banco do LinguaKit e
 * responde "esta venda veio de qual anúncio" sem depender de plataforma
 * nenhuma. Vale a pena mesmo com o pixel instalado, por três motivos: o
 * painel do Meta só conta o que o Meta vê, bloqueador de anúncio derruba
 * pixel e não derruba isto, e no dia em que a conta de anúncios for
 * suspensa — acontece — o histórico continua sendo seu.
 *
 * Guardado em `sessionStorage`, e não em `localStorage`, de propósito: morre
 * quando a aba fecha. Cobre o caso que importa (clicou no anúncio, navegou,
 * se cadastrou na mesma visita) sem plantar um identificador que acompanha a
 * pessoa por meses. Um rastreador a menos é uma promessa a menos para
 * quebrar.
 *
 * PRIMEIRO TOQUE VENCE. Quem chega por um anúncio, some uma semana e volta
 * pelo Google é crédito do anúncio — foi ele que apresentou o produto. Como
 * a memória é da sessão, "primeiro toque" aqui quer dizer "primeira página
 * desta visita", que é o que dá para saber sem seguir ninguém.
 */

export const CHAVE_DA_ORIGEM = 'lk_origem'

/** Nenhum campo passa disto. Protege o banco e a tela do painel. */
export const LIMITE = 64

export type Origem = {
  /** utm_source: meta, google, youtube, instagram… */
  origem: string | null
  /** utm_campaign: qual campanha. */
  campanha: string | null
  /** utm_content: qual criativo. É este que se otimiza no dia a dia. */
  conteudo: string | null
}

export const SEM_ORIGEM: Origem = { origem: null, campanha: null, conteudo: null }

/**
 * Limpa um valor de UTM.
 *
 * Minúsculas porque "Meta", "meta" e "META" são a mesma campanha e três
 * linhas diferentes num relatório. Só o que se usa em nome de campanha fica;
 * o resto vira hífen, para ninguém conseguir escrever HTML, SQL ou um texto
 * de três parágrafos na URL e ver aquilo aparecer no seu painel.
 */
export function limparValor(cru: unknown): string | null {
  if (typeof cru !== 'string') return null
  const limpo = cru
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITE)
  return limpo || null
}

/** A origem contida numa URL, ou nulo se não houver nenhuma. */
export function lerDaUrl(url: string): Origem | null {
  let params: URLSearchParams
  try {
    params = new URL(url).searchParams
  } catch {
    return null
  }

  const achada: Origem = {
    origem: limparValor(params.get('utm_source')),
    campanha: limparValor(params.get('utm_campaign')),
    conteudo: limparValor(params.get('utm_content')),
  }

  // Sem `utm_source` não há origem: campanha e criativo soltos não dizem de
  // onde veio, e guardá-los sozinhos encheria o painel de linha sem dono.
  return achada.origem ? achada : null
}

/** O que vai para o banco, já cortado. Aceita o que vier do navegador. */
export function normalizar(cru: unknown): Origem {
  if (!cru || typeof cru !== 'object') return SEM_ORIGEM
  const o = cru as Record<string, unknown>
  const origem = limparValor(o.origem)
  if (!origem) return SEM_ORIGEM
  return {
    origem,
    campanha: limparValor(o.campanha),
    conteudo: limparValor(o.conteudo),
  }
}

/**
 * Como a origem aparece no painel: "meta · morar-fora-01 · video-dublin".
 * Quem veio sem UTM nenhuma é "direto", que também é uma resposta.
 */
export function comoTexto(o: Origem): string {
  if (!o.origem) return 'direto'
  return [o.origem, o.campanha, o.conteudo].filter(Boolean).join(' · ')
}
