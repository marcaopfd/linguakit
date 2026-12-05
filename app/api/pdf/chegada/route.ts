import { NextRequest, NextResponse } from 'next/server'
import { renderToStream, DocumentProps } from '@react-pdf/renderer'
import { createElement, JSXElementConstructor, ReactElement } from 'react'
import { prisma, withDb } from '@/lib/db'
import { podeAbrir } from '@/lib/plano'
import { negarSeNaoPuderLerOCurso } from '@/lib/student-guard'
import { ChecklistDaChegadaPDF } from '@/lib/pdf-chegada'

export const runtime = 'nodejs'

/**
 * O Checklist da primeira semana fora, em PDF.
 *
 * O portão é o mesmo do Kit de bolso, e a ordem das conferências é a mesma
 * correção explicada em app/api/pdf/trilha/[trilha]/route.ts: quem é
 * primeiro, plano depois — senão a rota vira detector de assinante para quem
 * tiver um id de aluno na mão, e o professor, que não manda `?s=`, nunca
 * baixa o próprio material.
 */
export async function GET(req: NextRequest) {
  const negado = await negarSeNaoPuderLerOCurso(req)
  if (negado) return negado

  const studentId = new URL(req.url).searchParams.get('s')

  if (studentId) {
    const student = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { plan: true, planStatus: true, renewsAt: true },
    }))
    if (!student || !podeAbrir(student, { tipo: 'kit-de-bolso' })) {
      return NextResponse.json({ error: 'O checklist faz parte do plano completo' }, { status: 402 })
    }
  }

  const stream = await renderToStream(
    createElement(ChecklistDaChegadaPDF) as unknown as ReactElement<DocumentProps, JSXElementConstructor<DocumentProps>>,
  )

  const chunks: Uint8Array[] = []
  for await (const chunk of stream as AsyncIterable<Uint8Array>) chunks.push(chunk)

  return new NextResponse(Buffer.concat(chunks), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="LinguaKit_Checklist_primeira_semana_fora.pdf"',
      // `private` pelo mesmo motivo do kit: material pago não pode ficar num
      // cache compartilhado, servido a quem levou 402 aqui.
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
