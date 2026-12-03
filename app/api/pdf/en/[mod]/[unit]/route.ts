import { NextRequest, NextResponse } from 'next/server'
import { negarSeNaoPuderLerOCurso } from '@/lib/student-guard'
import { renderToStream, DocumentProps } from '@react-pdf/renderer'
import { createElement, JSXElementConstructor, ReactElement } from 'react'
import { EN_MODULES } from '@/lib/curriculum-en'
import { UnitPDF } from '@/lib/pdf-template'

export const runtime = 'nodejs'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ mod: string; unit: string }> },
) {
  // Antes bastava o id em `?s=` EXISTIR, o que abria as cem unidades dos dois
  // cursos para quem tivesse o id de qualquer aluno. Agora vale a mesma régua
  // do resto do portal: para quem tem senha, o link não basta.
  const negado = await negarSeNaoPuderLerOCurso(req)
  if (negado) return negado

  const { mod: modId, unit: unitIndexStr } = await params
  const unitIndex = parseInt(unitIndexStr)

  const mod = EN_MODULES.find(m => m.id === modId)
  const unit = mod?.units[unitIndex]

  if (!mod || !unit) {
    return NextResponse.json({ error: 'Unit not found' }, { status: 404 })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stream = await renderToStream(
    createElement(UnitPDF, { mod, unit, unitIndex, course: 'en' }) as unknown as ReactElement<DocumentProps, JSXElementConstructor<DocumentProps>>,
  )

  const chunks: Uint8Array[] = []
  for await (const chunk of stream as AsyncIterable<Uint8Array>) {
    chunks.push(chunk)
  }
  const buffer = Buffer.concat(chunks)

  const filename = `LinguaKit_EN_${mod.id}_Unit${unitIndex + 1}_${unit.title.replace(/[^a-z0-9]/gi, '_')}.pdf`

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      /*
       * `private`, e com hora marcada.
       *
       * O conteúdo é do curso pago e vem atrás de `negarSeNaoPuderLerOCurso`
       * — guardar isso num cache COMPARTILHADO (um proxy, a borda da Vercel)
       * entregaria a unidade a quem não passou pela porta. `private` diz que
       * só o navegador de quem pediu pode guardar.
       *
       * Uma hora é o bastante para quem toca no botão duas vezes, ou volta à
       * lição no mesmo estudo, não refazer a renderização inteira; e é curto
       * o bastante para uma correção de conteúdo chegar no mesmo dia.
       */
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
