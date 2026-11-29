import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { negarSeNaoForOAluno } from '@/lib/student-guard'

/**
 * A student's own answers, for the "your mistakes" view in the portal.
 *
 * Deliberately separate from GET /api/attempts, which stays teacher-only: that
 * one is the panel's analysis feed and may grow to carry more. This one is
 * scoped to a single studentId and returns only the fields the review screen
 * shows.
 *
 * Quem pode ler passa por `negarSeNaoForOAluno`: são as respostas que a
 * pessoa escreveu, e para quem tem senha o link /learn/<id> não basta. Para
 * quem não tem senha o link continua sendo a credencial — é o que mantém de
 * pé quem entrou pelo teste de nível.
 */
export async function GET(req: NextRequest) {
  const studentId = req.nextUrl.searchParams.get('studentId')
  if (!studentId) return NextResponse.json({ error: 'Missing studentId' }, { status: 400 })

  const negado = await negarSeNaoForOAluno(req, studentId)
  if (negado) return negado

  try {
    const attempts = await withDb(() => prisma.exerciseAttempt.findMany({
      take: 500,
      where: { studentId },
      select: {
        moduleId: true,
        unitIndex: true,
        exerciseType: true,
        question: true,
        answer: true,
        expected: true,
        correct: true,
        answeredAt: true,
      },
      orderBy: { answeredAt: 'desc' },
    }))
    return NextResponse.json({ attempts })
  } catch (err) {
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
