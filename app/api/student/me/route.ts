import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { sessaoDoAluno } from '@/lib/student-auth'

/** Who is logged in on this browser — used to bounce visitors to their course. */
export async function GET(req: NextRequest) {
  const sessao = sessaoDoAluno(req)
  if (!sessao) return NextResponse.json({ student: null })

  try {
    const student = await withDb(() => prisma.student.findUnique({
      where: { id: sessao.studentId },
      select: { id: true, name: true, course: true, sessionVersion: true },
    }))
    // Sessão de geração vencida responde "ninguém", que é o que ela é: a
    // troca de senha derrubou este cookie, e a tela tem de mostrar deslogado.
    if (!student || sessao.geracao < student.sessionVersion) {
      return NextResponse.json({ student: null })
    }
    return NextResponse.json({
      student: { id: student.id, name: student.name, course: student.course },
    })
  } catch (err) {
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
