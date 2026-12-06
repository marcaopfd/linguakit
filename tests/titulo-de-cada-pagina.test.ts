import { describe, expect, it, vi } from 'vitest'
import type { Metadata } from 'next'
import { paginasFixas } from '@/lib/sitemap'
import { SITE_URL } from '@/lib/site'

/**
 * CADA PÁGINA INDEXADA SE ANUNCIA COMO ELA MESMA.
 *
 * Isto já custou caro uma vez. `/test` é para onde aponta o comentário fixado
 * do YouTube — o link mais compartilhado do produto — e ela herdava o título
 * padrão do layout raiz, que em inglês dizia "LinguaKit — Brazilian
 * Portuguese". O teste de nível em português se anunciava à busca como
 * plataforma de português para estrangeiros.
 *
 * Foi consertado, com um layout de segmento por página (componente de cliente
 * não exporta `metadata`; está nos docs do Next). O que não existia era
 * alguém conferindo — e três URLs indexadas com o mesmo título competem entre
 * si na busca sem nenhum sintoma visível.
 *
 * Este teste não procura `title:` no texto do arquivo: ele IMPORTA o módulo e
 * lê o valor que o Next vai ler. Um `title` montado por template, por
 * constante ou por `generateMetadata` é conferido do mesmo jeito.
 *
 * A lista vem de `paginasFixas()`, a mesma que vai no sitemap: uma página
 * nova indexada sem título próprio cai aqui.
 */

// `next/font/google` é um transform do build do Next: fora dele a função
// não existe. O layout raiz é importado aqui só pelo `metadata`.
vi.mock('next/font/google', () => {
  const fonte = () => ({ variable: '--fonte-de-teste', className: 'fonte-de-teste' })
  return { Bricolage_Grotesque: fonte, Inter: fonte }
})

// As páginas do site público buscam dúvidas e contagens no banco ao serem
// RENDERIZADAS. Aqui nada é renderizado — só o `metadata` do módulo é lido —,
// mas o `import` constrói o cliente do Prisma, e não há banco neste teste.
vi.mock('@/lib/db', () => ({
  prisma: new Proxy({}, { get: () => new Proxy({}, { get: () => async () => null }) }),
  withDb: (rodar: () => unknown) => rodar(),
}))

import * as Raiz from '@/app/layout'
import * as Home from '@/app/page'
import * as MorarFora from '@/app/ingles-para-morar-fora/page'
import * as TestLayout from '@/app/test/layout'
import * as DuvidasPagina from '@/app/duvidas/page'
import * as CadastroLayout from '@/app/cadastro/layout'
import * as Termos from '@/app/termos/page'
import * as Privacidade from '@/app/privacidade/page'
import * as Reembolso from '@/app/reembolso/page'
import * as Contato from '@/app/contato/page'

/** Para cada caminho do sitemap, o módulo onde o Next acha o `metadata`. */
const ONDE: Record<string, { metadata?: Metadata; generateMetadata?: () => Metadata | Promise<Metadata> }> = {
  '/': Home,
  '/ingles-para-morar-fora': MorarFora,
  // Página de cliente: o metadata mora no layout do segmento.
  '/test': TestLayout,
  '/duvidas': DuvidasPagina,
  '/cadastro': CadastroLayout,
  '/termos': Termos,
  '/privacidade': Privacidade,
  '/reembolso': Reembolso,
  '/contato': Contato,
}

const caminhos = paginasFixas().map(p => p.url.replace(SITE_URL, '') || '/')

async function metadataDe(caminho: string): Promise<Metadata> {
  const mod = ONDE[caminho]
  if (!mod) throw new Error(`sem módulo mapeado para ${caminho}`)
  if (mod.generateMetadata) return await mod.generateMetadata()
  if (!mod.metadata) throw new Error(`${caminho} não exporta metadata`)
  return mod.metadata
}

/** O título como string, seja ele texto puro ou `{ absolute }`. */
function titulo(m: Metadata): string {
  const t = m.title
  if (typeof t === 'string') return t
  if (t && typeof t === 'object' && 'absolute' in t) return String(t.absolute)
  if (t && typeof t === 'object' && 'default' in t) return String(t.default)
  return ''
}

describe('cada página do sitemap se anuncia como ela mesma', () => {
  it('todo caminho do sitemap está mapeado aqui', async () => {
    expect(caminhos.filter(c => !ONDE[c])).toEqual([])
    expect(Object.keys(ONDE).filter(c => !caminhos.includes(c))).toEqual([])
    expect(caminhos.length).toBeGreaterThanOrEqual(9)
  })

  it('cada uma tem título próprio, e nenhum se repete', async () => {
    const titulos = new Map<string, string[]>()
    const sem: string[] = []

    for (const caminho of caminhos) {
      const t = titulo(await metadataDe(caminho))
      if (!t.trim()) { sem.push(caminho); continue }
      titulos.set(t, [...(titulos.get(t) ?? []), caminho])
    }

    expect(sem, 'páginas sem título próprio').toEqual([])

    // Dois caminhos com o MESMO título é o sintoma de herança: foi assim que
    // /test, /cadastro e a raiz saíram iguais.
    const repetidos = [...titulos.entries()].filter(([, onde]) => onde.length > 1)
    expect(repetidos.map(([t, onde]) => `${onde.join(' e ')}: "${t}"`)).toEqual([])
  })

  it('nenhuma serve o título PADRÃO do layout raiz', async () => {
    // Esta é a forma exata do bug: a página não declara nada, o Next sobe
    // até o layout raiz e serve o padrão dele. O sintoma é zero — a página
    // abre normalmente, com o título de outra coisa.
    const padrao = titulo(Raiz.metadata as Metadata)
    expect(padrao, 'o layout raiz tem de ter um padrão').toBeTruthy()

    const herdando: string[] = []
    for (const caminho of caminhos) {
      if (titulo(await metadataDe(caminho)) === padrao) herdando.push(caminho)
    }
    expect(herdando, 'páginas servindo o título padrão do layout raiz').toEqual([])
  })

  it('nem o título da home', async () => {
    const daHome = titulo(await metadataDe('/'))
    expect(daHome).toBeTruthy()
    const iguais: string[] = []
    for (const caminho of caminhos.filter(c => c !== '/')) {
      if (titulo(await metadataDe(caminho)) === daHome) iguais.push(caminho)
    }
    expect(iguais).toEqual([])
  })

  it('cada uma se declara canonical no próprio endereço', async () => {
    // Sem canonical, a mesma página responde com `?utm_source=` colado e a
    // busca trata cada variação como URL diferente — e o dinheiro de anúncio
    // é justamente o que cola esses parâmetros.
    const errados: string[] = []
    for (const caminho of caminhos) {
      const m = await metadataDe(caminho)
      const c = m.alternates?.canonical
      const texto = typeof c === 'string' ? c : c?.toString() ?? ''
      if (texto !== caminho) errados.push(`${caminho}: canonical "${texto}"`)
    }
    expect(errados).toEqual([])
  })

  it('e cada uma tem description própria', async () => {
    // O título é o que a pessoa lê na lista de resultados; a description é o
    // que a convence a clicar. Herdada, ela descreve outra página.
    const descricoes = new Map<string, string[]>()
    const sem: string[] = []
    for (const caminho of caminhos) {
      const d = (await metadataDe(caminho)).description ?? ''
      if (!d.trim()) { sem.push(caminho); continue }
      descricoes.set(d, [...(descricoes.get(d) ?? []), caminho])
    }
    expect(sem, 'páginas sem description').toEqual([])
    expect([...descricoes.values()].filter(onde => onde.length > 1)).toEqual([])
  })
})
