import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { firstSchedule } from '@/lib/review'
import { requireTeacher } from '@/lib/auth'
import { negarSeNaoForOAluno } from '@/lib/student-guard'
import { unidadeExiste } from '@/lib/unidades'

const MAX_TEXT = 500

/**
 * Records a student's answer to one exercise item.
 *
 * Public, like /api/progress: the student portal is reached either by session
 * or by the unguessable /learn/<id> link, and both must be able to report.
 * Only the first answer per item is kept — `create` on conflict does nothing,
 * because the lesson reveals the correct answer immediately and a second try
 * would record reading rather than knowing.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { studentId, moduleId, unitIndex, itemKey, exerciseType, question, answer, expected, correct } = body

    // O POST grava o que o aluno respondeu, e o GET é do professor. Antes
    // só o GET era guardado: qualquer um com o link podia escrever respostas
    // no histórico alheio — que é o que alimenta "seus erros" e a fila de
    // revisão, ou seja, dava para envenenar o estudo de outra pessoa.
    if (typeof studentId !== 'string' || !studentId || typeof itemKey !== 'string' || !itemKey) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // A unidade tem de existir, pelo mesmo motivo de /api/progress: o par
    // (módulo, unidade) tem índice único aqui e em ReviewItem, então par
    // inventado é linha permanente — e ReviewItem é a FILA DE REVISÃO, que a
    // pessoa vê como "seus erros".
    if (!unidadeExiste(moduleId, unitIndex)) {
      return NextResponse.json({ error: 'Esta unidade não existe.' }, { status: 400 })
    }

    const negado = await negarSeNaoForOAluno(req, studentId)
    if (negado) return negado
    if (typeof correct !== 'boolean') {
      return NextResponse.json({ error: 'correct must be a boolean' }, { status: 400 })
    }

    const trim = (v: unknown) => String(v ?? '').slice(0, MAX_TEXT)

    const created = await withDb(() => prisma.exerciseAttempt.createMany({
      data: [{
        studentId,
        moduleId: trim(moduleId),
        unitIndex,
        itemKey: trim(itemKey),
        exerciseType: trim(exerciseType),
        question: trim(question),
        answer: trim(answer),
        expected: trim(expected),
        correct,
      }],
      skipDuplicates: true,
    }))

    /**
     * A missed item joins the review queue — but only on the first encounter.
     * createMany reports 0 when the row already existed, which is also when the
     * student is re-answering something already scheduled; re-queueing then
     * would reset their progress on it.
     */
    if (created.count > 0 && !correct) {
      const { box, dueAt } = firstSchedule()
      await withDb(() => prisma.reviewItem.createMany({
        data: [{
          studentId,
          moduleId: trim(moduleId),
          unitIndex,
          itemKey: trim(itemKey),
          exerciseType: trim(exerciseType),
          question: trim(question),
          expected: trim(expected),
          box,
          dueAt,
        }],
        skipDuplicates: true,
      }))
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: 'Could not save answer' }, { status: 500 })
  }
}

/**
 * Quantas tentativas no máximo.
 *
 * O `@@unique([studentId, moduleId, unitIndex, itemKey])` guarda uma linha por
 * item, então o teto real é o tamanho do conteúdo — 4.429 itens hoje. Este
 * limite fica BEM acima dele de propósito: ele é rede, não corte. A tela do
 * painel calcula a porcentagem de acerto sobre o que recebe, e um corte que
 * mordesse de verdade faria a porcentagem ficar errada em silêncio, que é pior
 * do que uma página pesada.
 *
 * Por isso a resposta também diz quando bateu no teto: no dia em que o
 * conteúdo passar de 20 mil itens, isto aparece em vez de a conta começar a
 * mentir.
 */
const MAX_TENTATIVAS = 20000

/** The teacher's view of what a student has answered. */
export async function GET(req: NextRequest) {
  const denied = await requireTeacher(req)
  if (denied) return denied

  const studentId = req.nextUrl.searchParams.get('studentId')
  if (!studentId) return NextResponse.json({ error: 'Missing studentId' }, { status: 400 })

  try {
    /*
     * `select` com as colunas que a tela usa, e nada mais.
     *
     * Sem ele a consulta trazia `id` e `studentId` de cada linha — um cuid e
     * um cuid por tentativa, que a tela nunca lê — e o JSON inteiro ia para o
     * navegador. São as colunas de `app/students/[id]/view.tsx`, tipo
     * `Attempt`, e tests/consulta-do-painel.test.ts confere que as duas
     * listas continuam iguais.
     */
    const attempts = await withDb(() => prisma.exerciseAttempt.findMany({
      where: { studentId },
      select: {
        moduleId: true,
        unitIndex: true,
        itemKey: true,
        exerciseType: true,
        question: true,
        answer: true,
        expected: true,
        correct: true,
        answeredAt: true,
      },
      orderBy: { answeredAt: 'desc' },
      take: MAX_TENTATIVAS,
    }))
    return NextResponse.json({
      attempts,
      ...(attempts.length === MAX_TENTATIVAS ? { noTeto: true } : null),
    })
  } catch (err) {
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
