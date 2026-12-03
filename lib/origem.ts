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
 * ERA `sessionStorage`, por uma razão de privacidade que valia a pena e que
 * mesmo assim foi trocada. Vale registrar a troca inteira.
 *
 * A memória da aba cobria só "clicou no anúncio e se cadastrou na mesma
 * visita". Mas um curso de R$ 149 não se compra no primeiro clique: a pessoa
 * vê o anúncio, olha, fecha, pensa, e volta dias depois pelo Google ou
 * digitando o endereço. Toda venda dessas era registrada como "direto" — e o
 * efeito prático é que o anúncio que de fato trouxe o cliente aparecia como
 * se não tivesse trazido ninguém, com dinheiro real sendo decidido em cima
 * disso.
 *
 * Então a janela passou a ser de trinta dias, em `localStorage`, e o preço
 * disso está pago em três lugares: o registro guarda a data e EXPIRA sozinho
 * (passou de `JANELA_DIAS`, é como se não existisse); não há identificador
 * nenhum ali dentro, só o nome da campanha; e a política de privacidade
 * passou a dizer trinta dias, porque antes dizia "só enquanto a aba estiver
 * aberta" e isso deixaria de ser verdade.
 *
 * PRIMEIRO TOQUE VENCE. Quem chega por um anúncio, some uma semana e volta
 * pelo Google é crédito do anúncio — foi ele que apresentou o produto.
 */

export const CHAVE_DA_ORIGEM = 'lk_origem'

/** Por quantos dias a origem continua valendo. Depois disso, expira. */
export const JANELA_DIAS = 30

/** Nenhum campo passa disto. Protege o banco e a tela do painel. */
export const LIMITE = 64

export type Origem = {
  /** utm_source: meta, google, youtube, instagram… */
  origem: string | null
  /** utm_campaign: qual campanha. */
  campanha: string | null
  /** utm_content: qual criativo. É este que se otimiza no dia a dia. */
  conteudo: string | null
  /**
   * O SITE de onde a pessoa veio, quando não havia UTM: `instagram.com`,
   * `google.com`, `chatgpt.com`.
   *
   * Só o host, nunca a URL inteira. A URL de referência costuma trazer a
   * busca que a pessoa fez e às vezes um identificador da sessão dela no
   * outro site — e nada disso é preciso para responder "o Instagram traz
   * gente?". Guardar o host é a resposta toda; guardar o resto é só risco.
   */
  referencia: string | null
}

export const SEM_ORIGEM: Origem = { origem: null, campanha: null, conteudo: null, referencia: null }

/** O registro guardado no navegador: a origem mais a data de quando entrou. */
export type Registro = Origem & { em: string }

/**
 * O host de onde a pessoa veio, se for outro site.
 *
 * O próprio domínio não conta: navegar de uma página para outra dentro do
 * site faria toda segunda página parecer uma visita vinda de fora. `www.`
 * cai fora para instagram.com e www.instagram.com não virarem duas linhas.
 */
export function limparReferencia(referrer: unknown, aqui: string): string | null {
  if (typeof referrer !== 'string' || !referrer) return null
  let host: string
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
  if (!host) return null
  const nosso = aqui.toLowerCase().replace(/^www\./, '')
  if (host === nosso) return null
  return host.slice(0, LIMITE)
}

/**
 * O que está guardado, se ainda estiver valendo.
 *
 * Pura, e com `agora` por parâmetro, para o teste poder empurrar o relógio
 * sem esperar trinta dias. Qualquer coisa estranha — JSON quebrado, data que
 * não existe, registro de antes de a data passar a ser guardada — volta como
 * nulo, porque origem de validade desconhecida é pior do que origem nenhuma.
 */
export function lerGuardado(cru: string | null | undefined, agora: Date = new Date()): Origem | null {
  if (!cru) return null
  let r: Partial<Registro>
  try {
    r = JSON.parse(cru) as Partial<Registro>
  } catch {
    return null
  }

  const em = typeof r.em === 'string' ? Date.parse(r.em) : NaN
  if (Number.isNaN(em)) return null
  const dias = (agora.getTime() - em) / 86_400_000
  if (dias < 0 || dias > JANELA_DIAS) return null

  const origem = normalizar(r)
  return origem.origem || origem.referencia ? origem : null
}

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
    referencia: null,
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
  const referencia = limparValor(o.referencia)

  // Sem UTM, o site de onde veio ainda é resposta — e passou a ser guardado
  // justamente porque "direto" era metade do painel e não dizia nada.
  if (!origem) return referencia ? { ...SEM_ORIGEM, referencia } : SEM_ORIGEM

  return {
    origem,
    campanha: limparValor(o.campanha),
    conteudo: limparValor(o.conteudo),
    referencia,
  }
}

/**
 * Como a origem aparece no painel: "meta · morar-fora-01 · video-dublin".
 * Quem veio sem UTM nenhuma é "direto", que também é uma resposta.
 */
export function comoTexto(o: Origem): string {
  if (!o.origem) return o.referencia ? `via ${o.referencia}` : 'direto'
  return [o.origem, o.campanha, o.conteudo].filter(Boolean).join(' · ')
}
