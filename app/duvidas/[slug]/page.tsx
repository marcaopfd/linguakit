import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { PaginaLegal } from '@/components/PaginaLegal'
import { prisma, withDb } from '@/lib/db'
import { enderecoDaDuvida, idDoEndereco, perguntaPublica } from '@/lib/duvidas'
import { jsonLdSeguro } from '@/lib/json-ld'
import { LEGAL } from '@/lib/legal'
import { SITE_URL } from '@/lib/site'

/**
 * Uma dúvida, na sua própria página.
 *
 * Por que isto existe: cada pergunta é uma busca diferente. Quem digita "abrir
 * conta em banco na Irlanda sem comprovante de endereço" está a uma resposta de
 * distância de confiar neste produto, e `/duvidas` — uma página com todas as
 * respostas e um título só — disputa essa busca com trinta outras ao mesmo
 * tempo. Página por pergunta é o jeito de a resposta ser achada por quem tem
 * exatamente aquela pergunta.
 *
 * O que ela NÃO faz, e de propósito:
 *
 *   - não mostra quem perguntou. Nem o nome, nem o e-mail, nem o id do aluno.
 *     A consulta não os seleciona, como na lista: a pessoa mandou uma dúvida,
 *     não um depoimento;
 *   - não existe antes de o professor publicar. `published: false` é 404 —
 *     não "página vazia", não "em breve". Enquanto não foi publicada, a dúvida
 *     é de quem perguntou e de mais ninguém;
 *   - não aceita dois endereços para o mesmo conteúdo. Ver o `redirect` abaixo.
 */

/** A página lê o banco, então renderiza por requisição. */
export const dynamic = 'force-dynamic'

type Parametros = { params: Promise<{ slug: string }> }

/**
 * Busca a dúvida pelo id escondido no fim do endereço.
 *
 * Pelo ID e não pelo texto: o professor pode revisar a pergunta ao publicar, e
 * buscar pelo texto faria toda revisão quebrar o link de uma página que já
 * está indexada. Ver lib/duvidas.ts.
 */
async function acharDuvida(slug: string) {
  const id = idDoEndereco(slug)
  if (!id) return null

  return withDb(() => prisma.question.findFirst({
    where: { id, published: true, answer: { not: null } },
    select: { id: true, text: true, publishedText: true, answer: true, answeredAt: true },
  })).catch(() => null)
}

export async function generateMetadata({ params }: Parametros): Promise<Metadata> {
  const { slug } = await params
  const d = await acharDuvida(slug)
  if (!d) return { title: 'Dúvida não encontrada — LinguaKit', robots: { index: false } }

  const pergunta = perguntaPublica(d)
  // A descrição é o começo da RESPOSTA, não a pergunta repetida: é o que
  // aparece embaixo do título na busca, e é ali que a pessoa decide clicar.
  const resumo = (d.answer ?? '').replace(/\s+/g, ' ').trim()
  const canonica = `/duvidas/${enderecoDaDuvida(d)}`

  return {
    title: `${pergunta} — LinguaKit`,
    description: resumo.length > 157 ? `${resumo.slice(0, 157)}…` : resumo,
    alternates: { canonical: canonica },
    openGraph: {
      title: pergunta,
      description: resumo.slice(0, 200),
      type: 'article',
      locale: 'pt_BR',
      url: canonica,
    },
  }
}

export default async function DuvidaPage({ params }: Parametros) {
  const { slug } = await params
  const d = await acharDuvida(slug)
  if (!d) notFound()

  /**
   * Um conteúdo, um endereço.
   *
   * O id no fim é o que acha a página, então QUALQUER texto antes dele a abre:
   * `/duvidas/qualquer-coisa-cm3x9ab0001` responderia 200 com esta dúvida. Dez
   * endereços para a mesma resposta é conteúdo duplicado — e é também como se
   * põe texto escolhido por um estranho na URL de uma página nossa, que depois
   * circula como se a gente tivesse escrito.
   *
   * 308 para o endereço certo resolve os dois: existe um só, e é o nosso.
   */
  const certo = enderecoDaDuvida(d)
  if (decodeURIComponent(slug) !== certo) redirect(`/duvidas/${certo}`)

  const pergunta = perguntaPublica(d)
  const paragrafos = (d.answer ?? '').split('\n').filter(p => p.trim().length > 0)

  /**
   * QAPage, e não FAQPage.
   *
   * FAQPage é para uma página com VÁRIAS perguntas — é o que `/duvidas` usa, e
   * é o certo lá. Aqui é uma pergunta de uma pessoa com a resposta de quem
   * escreveu o curso, que é exatamente o que QAPage descreve. Declarar FAQPage
   * numa página de uma pergunta só é dizer à busca uma coisa que não é.
   */
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'QAPage',
    mainEntity: {
      '@type': 'Question',
      name: pergunta,
      text: pergunta,
      answerCount: 1,
      ...(d.answeredAt ? { dateCreated: d.answeredAt.toISOString() } : {}),
      acceptedAnswer: {
        '@type': 'Answer',
        text: d.answer,
        url: `${SITE_URL}/duvidas/${certo}`,
        ...(d.answeredAt ? { dateCreated: d.answeredAt.toISOString() } : {}),
        author: { '@type': 'Person', name: LEGAL.responsavel },
      },
    },
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdSeguro(jsonLd) }}
      />
      <PaginaLegal
        titulo={pergunta}
        resumo={`Respondida à mão por ${LEGAL.responsavel}. Quem perguntou não é identificado.`}
      >
        <p style={{ fontSize: '.9rem' }}>
          <Link href="/duvidas">← Todas as dúvidas respondidas</Link>
        </p>

        {paragrafos.map((p, i) => <p key={i}>{p}</p>)}

        {d.answeredAt && (
          <p style={{ fontSize: '.85rem', opacity: .65 }}>
            Respondida em{' '}
            <time dateTime={d.answeredAt.toISOString()}>
              {d.answeredAt.toLocaleDateString('pt-BR')}
            </time>
            {' '}por {LEGAL.responsavel}.
          </p>
        )}

        <h2>Tem a mesma dúvida?</h2>
        <p>
          Esta resposta foi escrita para um aluno e vale para quem tiver a mesma
          pergunta. Dentro do curso, em <strong>Minhas dúvidas</strong>, você
          manda a sua e recebe a resposta ali — sem o seu nome em lugar nenhum.
        </p>
        <p>
          O curso de inglês do A1 ao C2 é de graça:{' '}
          <Link href="/cadastro">criar a minha conta</Link> leva um minuto. Se o
          seu caso é mudar de país, o que preparei para isso está na{' '}
          <Link href="/ingles-para-morar-fora">página do curso</Link>.
        </p>
      </PaginaLegal>
    </>
  )
}
