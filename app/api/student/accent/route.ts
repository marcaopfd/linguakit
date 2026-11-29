import { NextRequest, NextResponse } from 'next/server'
import { accentTag, isKnownAccent } from '@/lib/accents'
import { prisma, withDb } from '@/lib/db'
import { negarSeNaoForOAluno } from '@/lib/student-guard'

/**
 * Saves which accent a student wants the course spoken in.
 *
 * Passa por `negarSeNaoForOAluno`, como todas as rotas que agem sobre um
 * aluno. O argumento antigo era que o pior que um estranho com o link faria
 * aqui é trocar a voz — verdade, e mesmo assim a régua tem de ser uma só:
 * enquanto cada rota decidia sozinha o que era "pouco grave", uma delas
 * acabou devolvendo o e-mail da pessoa.
 */
export async function POST(req: NextRequest) {
  try {
    const { studentId, accent } = await req.json()

    if (!studentId || typeof studentId !== 'string') {
      return NextResponse.json({ error: 'Missing studentId' }, { status: 400 })
    }
    if (!isKnownAccent(accent)) {
      return NextResponse.json({ error: 'Unknown accent' }, { status: 400 })
    }

    const negado = await negarSeNaoForOAluno(req, studentId)
    if (negado) return negado

    const student = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { course: true, testResult: { select: { course: true } } },
    }))
    if (!student) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 })
    }

    // An accent from the other course would have the lesson read in the wrong
    // language, so it is rejected rather than quietly ignored.
    const course = student.course ?? student.testResult?.course
    if (accentTag(course, accent) !== accent) {
      return NextResponse.json({ error: 'Accent does not belong to this course' }, { status: 400 })
    }

    await withDb(() => prisma.student.update({
      where: { id: studentId },
      data: { accent },
    }))

    return NextResponse.json({ ok: true, accent })
  } catch (err) {
    return NextResponse.json(
      { error: 'Could not save the accent' },
      { status: 500 },
    )
  }
}
