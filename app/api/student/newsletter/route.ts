import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { podeAgirComo, sessaoDoAluno } from '@/lib/student-auth'

/**
 * Ligar e desligar o consentimento da newsletter.
 *
 * A POLÍTICA DE PRIVACIDADE JÁ PROMETIA ISTO: "o consentimento da newsletter
 * você desmarca quando quiser". Não dava. A caixinha existia no cadastro, o
 * `sim` ia para o banco com a data, e depois não havia tela nenhuma para
 * mudar de ideia — nem rota.
 *
 * Não é detalhe de produto: o art. 8º, §5º da LGPD diz que o consentimento
 * pode ser revogado a qualquer momento, por procedimento gratuito e
 * facilitado. Prometer na política e não entregar é o pior dos dois mundos,
 * porque o texto é a prova de que a obrigação era conhecida.
 *
 * `newsletterAt` guarda QUANDO o sim foi dado, que é o que prova o
 * consentimento. Ao desmarcar, a data é apagada junto: um `newsletterAt` de
 * um consentimento revogado não prova nada e só confunde quem for auditar.
 * Ao marcar de novo, a data é a de agora — o consentimento novo é novo.
 *
 * Passa por `podeAgirComo` pelo mesmo motivo do nome: para quem já tem senha,
 * o link /learn/<id> não é credencial suficiente para mudar o que a pessoa
 * aceitou receber no e-mail dela.
 */
export async function POST(req: NextRequest) {
  try {
    const { studentId, newsletter } = await req.json()
    if (typeof studentId !== 'string' || !studentId) {
      return NextResponse.json({ error: 'Missing studentId' }, { status: 400 })
    }
    if (typeof newsletter !== 'boolean') {
      return NextResponse.json({ error: 'Missing newsletter' }, { status: 400 })
    }

    const aluno = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { password: true, sessionVersion: true },
    }))
    if (!aluno) return NextResponse.json({ error: 'Sem acesso.' }, { status: 403 })
    if (!podeAgirComo({
      sessao: sessaoDoAluno(req),
      studentId,
      temSenha: aluno.password !== null,
      geracaoAtual: aluno.sessionVersion,
    })) {
      return NextResponse.json({ error: 'Sem acesso.' }, { status: 403 })
    }

    await withDb(() => prisma.student.update({
      where: { id: studentId },
      data: {
        newsletter,
        newsletterAt: newsletter ? new Date() : null,
      },
    }))

    return NextResponse.json({ ok: true, newsletter })
  } catch {
    return NextResponse.json({ error: 'Não foi possível salvar a sua escolha.' }, { status: 500 })
  }
}
