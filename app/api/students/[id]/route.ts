import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { isTeacher, requireTeacher } from '@/lib/auth'
import { negarSeNaoForOAluno } from '@/lib/student-guard'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  // Esta rota devolve o E-MAIL da pessoa, além do plano, da data de renovação
  // e do histórico de aulas — e até agora não conferia nada. Quem tivesse o
  // link de alguém lia tudo isso, inclusive de quem criou conta com senha,
  // que é justamente o caso em que a regra diz que o link não basta.
  //
  // DOIS chamadores legítimos, e é por isso que o portão aqui é duplo: o
  // portal do aluno (que pede a própria conta) e o painel do professor em
  // /students/<id>, que precisa ler a conta de QUALQUER aluno. Guardar só
  // pela régua do aluno trancaria o professor para fora da própria
  // ferramenta.
  if (!(await isTeacher(req))) {
    const negado = await negarSeNaoForOAluno(req, id)
    if (negado) return negado
  }

  try {
    // Select fields explicitly — never spread the row, which would ship the
    // password hash.
    const student = await withDb(() => prisma.student.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        course: true,
        accent: true,
        createdAt: true,
        // O plano, para o portal saber se mostra o convite para assinar ou o
        // selo de quem já assinou. Sem isto a tela não tinha como perguntar,
        // e o único caminho para /assinar era esbarrar num cadeado.
        plan: true,
        planStatus: true,
        renewsAt: true,
        testResult: true,
        lessons: { orderBy: { completedAt: 'asc' } },
      },
    }))
    if (!student) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ student })
  } catch (err) {
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireTeacher(req)
  if (denied) return denied

  const { id } = await params
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  try {
    // Every table that references Student must be cleared first: the foreign
    // keys are RESTRICT, so a leftover row blocks the delete.
    await withDb(() => prisma.question.deleteMany({ where: { studentId: id } }))
    await withDb(() => prisma.musicNote.deleteMany({ where: { studentId: id } }))
    await withDb(() => prisma.reviewItem.deleteMany({ where: { studentId: id } }))
    await withDb(() => prisma.exerciseAttempt.deleteMany({ where: { studentId: id } }))
    await withDb(() => prisma.testResult.deleteMany({ where: { studentId: id } }))
    await withDb(() => prisma.studentLesson.deleteMany({ where: { studentId: id } }))

    // PaymentNotice não tem chave estrangeira — ele é o registro do que a
    // Kiwify disse, e existe mesmo sem aluno. Mas guarda o e-mail da pessoa,
    // então sai junto com ela. Apagar pelo id E pelo e-mail: o aviso que
    // chegou antes de a conta existir só conhece o e-mail.
    const indo = await withDb(() => prisma.student.findUnique({
      where: { id },
      select: { email: true },
    }))
    await withDb(() => prisma.paymentNotice.deleteMany({
      where: indo?.email ? { OR: [{ studentId: id }, { email: indo.email }] } : { studentId: id },
    }))

    await withDb(() => prisma.student.delete({ where: { id } }))
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: 'Could not delete student' }, { status: 500 })
  }
}
