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

  /**
   * Apagar um aluno é tudo ou nada.
   *
   * COMO ERA: sete escritas soltas, uma por tabela, na ordem exigida pelas
   * chaves estrangeiras RESTRICT. Dois problemas, e o segundo é o grave:
   *
   *   1. A lista tinha de ser mantida à mão. No dia em que o schema ganhasse
   *      a sétima tabela ligada a Student e ninguém acrescentasse a linha,
   *      apagar um aluno passaria a falhar.
   *
   *   2. Sem transação, uma falha NO MEIO — a conexão do Neon caindo, o
   *      tempo da função estourando — deixava a pessoa existindo pela
   *      metade: as respostas e as dúvidas apagadas, o aluno ainda lá. Numa
   *      exclusão pedida por quem está exercendo um direito da LGPD, "apagou
   *      metade" é o pior resultado possível: o dado some sem que o registro
   *      saia, e ninguém sabe disso olhando a tela.
   *
   * COMO É: as seis tabelas saem por CASCADE, decidido no banco (ver a
   * migração 20261203100000_cascade_e_indices), e o que sobra roda numa
   * transação. Ou a pessoa inteira sai, ou nada sai e o erro aparece.
   *
   * PaymentNotice continua à parte, de propósito: não tem chave estrangeira,
   * porque é o registro do que a Kiwify disse e precisa existir mesmo sem
   * aluno nenhum com aquele e-mail. Mas guarda o e-mail da pessoa, então sai
   * junto — pelo id E pelo e-mail, já que o aviso que chegou antes de a conta
   * existir só conhece o e-mail.
   */
  try {
    const apagado = await withDb(() => prisma.$transaction(async tx => {
      const indo = await tx.student.findUnique({ where: { id }, select: { email: true } })
      if (!indo) return false

      await tx.paymentNotice.deleteMany({
        where: indo.email ? { OR: [{ studentId: id }, { email: indo.email }] } : { studentId: id },
      })
      // As seis tabelas do aluno saem com ele, por CASCADE.
      await tx.student.delete({ where: { id } })
      return true
    }))

    // Antes isto era um 500: `student.delete` em id inexistente lança P2025 e
    // caía no catch. "Não deu" e "já não existia" são respostas diferentes.
    if (!apagado) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: 'Could not delete student' }, { status: 500 })
  }
}
