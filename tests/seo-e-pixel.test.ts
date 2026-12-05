import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import manifest from '@/app/manifest'
import { paginasFixas } from '@/lib/sitemap'
import { LEGAL } from '@/lib/legal'
import { PRECOS } from '@/lib/precos'
import { SITE_URL } from '@/lib/site'

const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

/**
 * O código sem o que ele explica sobre si.
 *
 * Três vezes neste projeto um teste passou lendo um comentário em vez da
 * linha de código que o comentário explicava. Os arquivos deste bloco são
 * os piores para isso: os comentários do pixel e do sitemap citam
 * literalmente `/obrigado`, `?lang=` e `InitiateCheckout`, que são
 * justamente as coisas que os testes aqui proíbem.
 */
const semComentarios = (fonte: string) => fonte
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

describe('o sitemap', () => {
  // As páginas escritas à mão. As dúvidas publicadas entram no arquivo final
  // vindas do banco (app/sitemap.ts) e têm teste próprio em duvidas.test.ts:
  // este bloco mede a DECISÃO de quem entra, e não precisa de rede para isso.
  const mapa = paginasFixas()
  const urls = mapa.map(e => e.url)

  it('não lista a mesma página duas vezes com parâmetro diferente', () => {
    // `/test?lang=en` e `/test?lang=pt` eram duas linhas para uma página. O
    // Google vê `/test` duas vezes, escolhe uma e marca a outra como
    // duplicada — e passa a confiar menos no arquivo inteiro.
    expect(urls).toEqual([...new Set(urls)])
    expect(urls.filter(u => u.includes('?'))).toEqual([])
  })

  it('não convida o Google para páginas que mandamos ele não indexar', () => {
    // `/obrigado` é `robots: { index: false }`, e página noindex no sitemap
    // é erro no Search Console, com todas as letras.
    const marcada = ler('app/obrigado/page.tsx')
    expect(marcada).toMatch(/index:\s*false/)
    expect(urls.some(u => u.includes('/obrigado'))).toBe(false)
    for (const privada of ['/learn', '/painel', '/students', '/login', '/cadastro/']) {
      expect(urls.some(u => u.includes(privada))).toBe(false)
    }
  })

  it('só tem data quem tem uma data de verdade', () => {
    // `lastModified: now` em tudo, a cada build, diz que a política de
    // privacidade e a home mudaram no mesmo segundo. A própria documentação
    // do Google diz que ele ignora o lastmod de quem faz isso: a informação
    // estava errada E não servia para nada.
    const comData = mapa.filter(e => e.lastModified)
    const legais = ['/termos', '/privacidade', '/reembolso', '/contato']
    expect(comData.map(e => e.url).sort())
      .toEqual(legais.map(p => `${SITE_URL}${p}`).sort())
    for (const e of comData) {
      expect(new Date(e.lastModified as Date).toISOString().slice(0, 10))
        .toBe(LEGAL.atualizadoEm)
    }
  })

  it('aponta para o domínio de verdade, lido de um lugar só', () => {
    for (const u of urls) expect(u.startsWith(SITE_URL)).toBe(true)
    expect(ler('app/sitemap.ts')).not.toContain('linguakit.vercel.app')
  })
})

describe('o manifesto do atalho na tela de início', () => {
  it('usa as cores do site, e não duas parecidas', () => {
    // Estavam em #faf7f0 e #1a1814, de uma paleta que o site não usa mais.
    // A diferença aparece na barra de endereço do Android e na tela de
    // abertura de quem instalou o atalho.
    const css = ler('app/globals.css')
    const m = manifest()
    expect(css).toContain(m.background_color as string)
    expect(css).toContain(m.theme_color as string)
  })
})

describe('os dados estruturados', () => {
  const home = ler('app/page.tsx')
  const landing = ler('app/ingles-para-morar-fora/page.tsx')

  it('a home se declara canonical, com OpenGraph e com JSON-LD', () => {
    // Sem canonical, a mesma home responde em `/`, com `?utm_source=` colado
    // pelo anúncio e no `www` — três endereços, e o Google escolhe um
    // sozinho. Sem OpenGraph, o link colado no WhatsApp vira texto cinza. E
    // sem JSON-LD o Google não sabe que isto é um curso.
    const codigo = semComentarios(home)
    expect(codigo).toMatch(/alternates:\s*\{\s*canonical:\s*'\/'/)
    expect(codigo).toContain('openGraph')
    expect(codigo).toContain("'@type': 'Course'")
    expect(codigo).toContain("'@type': 'FAQPage'")
    expect(codigo).toContain("'@type': 'WebSite'")
  })

  it('o JSON-LD das duas páginas passa pelo escape, nunca por stringify cru', () => {
    // `</script>` dentro do objeto fecha o bloco e abre outro. Em /duvidas o
    // texto vinha de formulário público: era XSS armazenado.
    for (const [nome, fonte] of [['home', home], ['landing', landing], ['duvidas', ler('app/duvidas/page.tsx')]] as const) {
      expect(fonte, nome).toContain('jsonLdSeguro(jsonLd)')
      expect(semComentarios(fonte), nome).not.toContain('JSON.stringify(jsonLd)')
    }
  })

  it('o FAQ estruturado é o mesmo que está na tela', () => {
    // Copiar as perguntas para dentro do JSON-LD cria uma segunda versão que
    // envelhece sozinha, e dado estruturado que não bate com a página é
    // motivo de penalidade, não de resultado rico.
    for (const fonte of [home, landing]) {
      expect(fonte).toMatch(/mainEntity:\s*PERGUNTAS\.map/)
    }
  })

  it('o preço do curso declarado sai de lib/precos.ts', () => {
    // Sem `offers` o resultado rico de curso não é elegível. Com o preço
    // cravado à mão, ele passa a anunciar valor diferente do cobrado no dia
    // em que o plano mudar — que é exatamente o art. 30 do CDC.
    expect(landing).toContain('offers:')
    expect(landing).toContain('PRECOS.annual.centavos / 100')
    expect(landing).toContain('PRECOS.monthly.centavos / 100')
    const reais = (PRECOS.annual.centavos / 100).toFixed(2)
    expect(semComentarios(landing)).not.toContain(`price: '${reais}'`)
    expect(landing).toContain("priceCurrency: 'BRL'")
  })

  it('a home declara que o curso dela é grátis, porque é', () => {
    // "Grátis" é o argumento principal da página. Sem dizer o preço, a busca
    // não sabe disso; dizendo um preço qualquer, a página mentiria.
    const codigo = semComentarios(home)
    expect(codigo).toMatch(/isAccessibleForFree:\s*true/)
    expect(codigo).toMatch(/price:\s*'0'/)
  })
})

describe('o pixel e as telas privadas', () => {
  const pixel = ler('components/PixelDoMeta.tsx')
  const codigo = semComentarios(pixel)

  it('a lista de telas privadas cobre o portal, o painel e o login', () => {
    for (const p of ['/learn', '/painel', '/students', '/login']) {
      expect(codigo).toContain(`'${p}'`)
    }
  })

  it('avisarPixel desiste sozinho numa tela privada', () => {
    // O script já não carregava em /learn, mas `avisarPixel` não sabia: quem
    // chegasse à tela de planos por navegação interna já tinha o `fbq`
    // carregado da página anterior, e o evento ia levando `/learn/<id>` —
    // que é a credencial do aluno — para o Meta.
    const corpo = codigo.slice(codigo.indexOf('export function avisarPixel'))
    expect(corpo).toMatch(/PRIVADAS\.some\([\s\S]*?\)\)\s*return/)
    expect(corpo.indexOf('return')).toBeLessThan(corpo.indexOf("window.fbq?.('track'"))
  })

  it('nenhuma tela privada chama o pixel', () => {
    // O conserto do vazamento foi em dois lugares: a guarda em avisarPixel, e
    // a chamada que não devia existir na tela de planos.
    const planos = ler('app/learn/[studentId]/assinar/view.tsx')
    expect(semComentarios(planos)).not.toContain('avisarPixel')
  })

  it('o evento carrega valor e nome, lidos de lib/precos.ts', () => {
    // Evento pelado diz "aconteceu alguma coisa". Com value e currency ele
    // entra no cálculo de retorno, e o algoritmo passa a procurar quem
    // converte em vez de quem clica.
    expect(codigo).toContain('PRECOS.annual.centavos / 100')
    expect(codigo).toContain("currency: 'BRL'")
    expect(codigo).toContain('content_name')
    expect(codigo).not.toMatch(/value:\s*\d/)
  })

  it('o PageView é um componente à parte, e não uma linha do init', () => {
    // No App Router o init roda uma vez: a pessoa entrava na home, ia para a
    // página de vendas, abria uma dúvida e voltava — e o Meta via UMA visita.
    expect(codigo).toContain('function PageView')
    expect(codigo).toMatch(/useEffect\([\s\S]*?'track',\s*'PageView'[\s\S]*?\[caminho\]\)/)
    const init = codigo.slice(codigo.indexOf("fbq('init'"))
    expect(init.slice(0, init.indexOf('`'))).not.toContain('PageView')
  })

  it('os eventos de funil da página pública estão todos lá', () => {
    const venda = semComentarios(ler('components/PixelDaVenda.tsx'))
    expect(venda).toContain("avisarPixel('ViewContent'")
    expect(venda).toContain("avisarPixel('Lead'")
    expect(semComentarios(ler('app/cadastro/page.tsx'))).toContain("avisarPixel('CompleteRegistration'")
  })
})
