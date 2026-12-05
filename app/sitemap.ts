import type { MetadataRoute } from 'next'
import { prisma, withDb } from '@/lib/db'
import { linhasDasDuvidas, paginasFixas } from '@/lib/sitemap'

/**
 * O sitemap: as páginas escritas à mão, mais uma linha por dúvida publicada.
 *
 * As duas listas e o porquê de cada escolha estão em lib/sitemap.ts, que é
 * pura e tem teste. Aqui fica só a ida ao banco.
 *
 * `revalidate` existe porque sitemap.ts é um Route Handler CACHEADO por
 * padrão (doc do Next 16, 03-file-conventions/01-metadata/sitemap.md): sem ele,
 * o arquivo seria montado uma vez no build e uma dúvida publicada na terça só
 * apareceria no próximo deploy. Uma hora é tempo de sobra para um sitemap, e
 * evita ir ao banco a cada visita de robô.
 */
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  /**
   * Se o banco não responder, o sitemap sai sem as dúvidas em vez de o build
   * cair. Sitemap incompleto é um problema de SEO; build quebrado é o site
   * fora do ar.
   */
  const duvidas = await withDb(() => prisma.question.findMany({
    where: { published: true, answer: { not: null } },
    select: { id: true, text: true, publishedText: true, answeredAt: true },
    orderBy: { answeredAt: 'desc' },
    take: 1000,
  })).catch(() => [])

  return [...paginasFixas(), ...linhasDasDuvidas(duvidas)]
}
