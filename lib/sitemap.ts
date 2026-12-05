import type { MetadataRoute } from 'next'
import { enderecoDaDuvida, type DuvidaGuardada } from './duvidas'
import { LEGAL } from './legal'
import { SITE_URL } from './site'

/**
 * Só as páginas feitas para serem achadas.
 *
 * A de vendas vem com prioridade 1, igual à raiz: é ela que responde à busca
 * de quem procura "inglês para morar fora", e é para onde o anúncio aponta.
 *
 * ─── Duas coisas que estavam erradas aqui ─────────────────────────────────
 *
 * 1. `/test?lang=en` e `/test?lang=pt` eram DUAS LINHAS para a mesma página.
 *    Para o Google, `?lang=` é parâmetro: ele vê `/test` duas vezes, escolhe
 *    uma como canônica e marca a outra como duplicada — e sitemap com
 *    duplicata é sitemap em que ele passa a confiar menos. `/test` sozinho
 *    existe (é a tela das duas portas) e é a página que deve ser indexada;
 *    o parâmetro é para quem chega por um link nosso, não pela busca.
 *
 * 2. `lastModified: now` em TODAS as páginas, em todo build. Isso diz ao
 *    Google que a política de privacidade e a home mudaram no mesmo
 *    segundo, toda vez que qualquer coisa é publicada. Data que muda sem o
 *    conteúdo mudar é ruído, e a documentação do próprio Google diz que ele
 *    ignora o `lastmod` de quem faz isso — ou seja, a informação estava
 *    errada E não servia para nada.
 *
 *    Agora só tem data quem tem uma data DE VERDADE: as quatro páginas
 *    legais, que carregam `LEGAL.atualizadoEm` e são atualizadas à mão
 *    quando o texto muda. Para o resto, `lastmod` é opcional e a ausência
 *    é honesta. No dia em que houver uma data real por página — vinda do
 *    git, de um CMS, do que for —, ela entra aqui.
 *
 * O QUE NÃO ENTRA, e por quê:
 *
 *   `/obrigado` — a própria página é `robots: { index: false }`, porque só
 *   faz sentido para quem acabou de voltar do checkout. Pôr no sitemap uma
 *   página marcada como noindex é pedir ao Google que rastreie uma porta
 *   que a gente fechou, e o Search Console reclama disso com todas as
 *   letras ("Excluída pela tag noindex").
 *
 *   `/learn`, `/painel`, `/students` — privadas, e `robots.ts` as bloqueia.
 *
 * ─── E as dúvidas publicadas, uma por uma ─────────────────────────────────
 *
 * Cada `/duvidas/<endereço>` entra aqui com a data em que foi RESPONDIDA, que
 * é uma data de verdade e não muda sozinha — exatamente o critério do item 2
 * acima. Elas são o único conteúdo deste site que cresce sem eu escrever
 * página nova, e são o que a busca mais quer: pergunta de gente de verdade com
 * resposta à mão.
 *
 * Só as publicadas: pôr no sitemap o endereço de uma dúvida que ainda não foi
 * ao ar é pedir ao Google que rastreie um 404 — e, pior, revelar que ela
 * existe antes de eu ter decidido publicá-la.
 *
 * ─── Por que isto é uma biblioteca, e não só o app/sitemap.ts ─────────────
 *
 * Porque as duas metades se medem de jeitos diferentes. A lista de páginas
 * escritas à mão é uma decisão — o que entra, o que não entra, quem tem data —
 * e tem teste desde sempre; as dúvidas vêm do banco. Com as duas na mesma
 * função, aquele teste passaria a abrir conexão com o Postgres para conferir
 * que `/obrigado` não está no sitemap. Teste que depende de rede é teste que
 * um dia fica vermelho sem ninguém ter mexido no código.
 */

/** As páginas escritas à mão. Pura: é a lista, e nada mais. */
export function paginasFixas(): MetadataRoute.Sitemap {
  const base = SITE_URL

  /** A data das páginas legais, que é mantida à mão e por isso é real. */
  const legal = new Date(`${LEGAL.atualizadoEm}T00:00:00Z`)

  return [
    { url: base, changeFrequency: 'monthly', priority: 1 },
    { url: `${base}/ingles-para-morar-fora`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/test`, changeFrequency: 'monthly', priority: 0.9 },
    // As dúvidas crescem com o tempo e são o conteúdo que a busca quer:
    // pergunta de gente de verdade com resposta escrita à mão.
    { url: `${base}/duvidas`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${base}/cadastro`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/termos`, lastModified: legal, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/privacidade`, lastModified: legal, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/reembolso`, lastModified: legal, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/contato`, lastModified: legal, changeFrequency: 'yearly', priority: 0.3 },
  ]
}

export type DuvidaDoMapa = Pick<DuvidaGuardada, 'text' | 'publishedText'> & {
  id: string
  answeredAt: Date | null
}

/**
 * Uma linha por dúvida publicada.
 *
 * `lastModified` é a data em que a resposta foi ESCRITA: real, e por isso
 * declarada — é o mesmo critério das páginas legais. Dúvida sem data de
 * resposta sai sem data, em vez de sair com a data de hoje.
 *
 * `priority` abaixo da lista (`/duvidas`, 0.8) porque a lista é a porta: ela
 * leva a todas, e é ela que eu quero que o Google rastreie primeiro.
 */
export function linhasDasDuvidas(duvidas: DuvidaDoMapa[]): MetadataRoute.Sitemap {
  return duvidas.map(d => ({
    url: `${SITE_URL}/duvidas/${enderecoDaDuvida(d)}`,
    ...(d.answeredAt ? { lastModified: d.answeredAt } : {}),
    changeFrequency: 'yearly' as const,
    priority: 0.7,
  }))
}
