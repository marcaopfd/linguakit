import { NextRequest, NextResponse } from 'next/server'
import { renderToStream, DocumentProps } from '@react-pdf/renderer'
import { createElement, JSXElementConstructor, ReactElement } from 'react'
import { prisma, withDb } from '@/lib/db'
import { podeAbrir } from '@/lib/plano'
import { negarSeNaoPuderLerOCurso } from '@/lib/student-guard'
import { KitDeBolsoPDF } from '@/lib/pdf-kit'
import { trilhaPorId } from '@/lib/trilhas'
import { frasesDoKit } from '@/lib/trilhas/kit'

export const runtime = 'nodejs'

/** O Kit de bolso de uma trilha, em PDF. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ trilha: string }> },
) {
  /**
   * A ORDEM AQUI É A CORREÇÃO.
   *
   * Estava: confere o plano do id que veio na URL (402), e só DEPOIS confere
   * se quem pede é aquele aluno (403). Dois estragos:
   *
   *   1. Virava um detector de assinante. Com o id de alguém na mão — e ele
   *      circula em print e em grupo — a resposta contava o que a pessoa
   *      paga: 402 em quem não assina, outra coisa em quem assina. Dado de
   *      cliente entregue a quem só adivinhou uma URL.
   *
   *   2. O PROFESSOR nunca baixava o kit. Ele não manda `?s=`, então o aluno
   *      saía nulo e a rota respondia 402 — "faz parte do plano completo" —
   *      para quem escreveu o produto.
   *
   * Agora: quem é primeiro, plano depois.
   */
  const negado = await negarSeNaoPuderLerOCurso(req)
  if (negado) return negado

  const studentId = new URL(req.url).searchParams.get('s')

  // Sem `?s=` só chega quem é professor: `negarSeNaoPuderLerOCurso` devolveu
  // 401 para todo o resto. E o professor não tem plano a conferir.
  if (studentId) {
    const student = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { plan: true, planStatus: true, renewsAt: true },
    }))
    if (!student || !podeAbrir(student, { tipo: 'kit-de-bolso' })) {
      return NextResponse.json({ error: 'O kit faz parte do plano completo' }, { status: 402 })
    }
  }

  const { trilha: trilhaId } = await params
  const trilha = trilhaPorId(trilhaId)
  const grupos = trilha ? frasesDoKit(trilha) : []
  if (!trilha || !grupos.length) {
    return NextResponse.json({ error: 'Trilha sem kit' }, { status: 404 })
  }

  const stream = await renderToStream(
    createElement(KitDeBolsoPDF, { trilha: trilha.nome, promessa: trilha.promessa, grupos }) as unknown as ReactElement<DocumentProps, JSXElementConstructor<DocumentProps>>,
  )

  const chunks: Uint8Array[] = []
  for await (const chunk of stream as AsyncIterable<Uint8Array>) chunks.push(chunk)

  const nome = `LinguaKit_Kit_de_bolso_${trilha.nome.replace(/[^a-z0-9]/gi, '_')}.pdf`
  return new NextResponse(Buffer.concat(chunks), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nome}"`,
      /*
       * `private`: o kit é do plano pago, e a rota acima já cobra isso. Num
       * cache compartilhado — um proxy, a borda — ele seria servido a quem
       * recebesse um 402 aqui. Uma hora cobre o segundo toque no botão sem
       * segurar uma correção de frase até amanhã.
       */
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
