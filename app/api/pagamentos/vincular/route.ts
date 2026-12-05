import { NextRequest, NextResponse } from 'next/server'
import { requireTeacher } from '@/lib/auth'
import { prisma, withDb } from '@/lib/db'
import { aplicarPagamentoPendente, liberouAcesso } from '@/lib/pagamento'
import { normaliseEmail } from '@/lib/student-auth'

/**
 * Ligar à mão um pagamento que não achou dono.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * ESTA ROTA É A OUTRA METADE DO PORTÃO DO COMMIT ANTERIOR.
 *
 * Um aviso sem dono — alguém pagou com um e-mail e tem conta com outro — não
 * entra mais em conta nenhuma só porque alguém digitou aquele e-mail: entra com
 * a prova (o token assinado do e-mail da compra) ou não entra. Isso fecha o
 * roubo e deixa um caso legítimo de fora: quem pagou com o e-mail do trabalho,
 * tem conta com o pessoal e não guardou o e-mail da compra.
 *
 * Para esse caso a resposta é esta tela, e a prova sou eu: o professor vê o
 * e-mail que pagou, fala com a pessoa, confere que é ela, e liga as duas
 * pontas. Sem isto, o portão teria transformado um pagamento perdido em
 * pagamento perdido PARA SEMPRE — e aí ele seria pior que o furo.
 *
 * `provado: true` aqui é literalmente verdade, e é o único lugar do código
 * onde ela é afirmada por uma pessoa em vez de por um token. Por isso a
 * primeira linha é `requireTeacher`, antes de ler o corpo.
 *
 * Aceita o ALUNO por e-mail ou por id, porque na tela eu tenho os dois à mão.
 * O aviso vem por id: é o que está na lista, e dois avisos do mesmo e-mail não
 * se confundem.
 */
export async function POST(req: NextRequest) {
  const negado = await requireTeacher(req)
  if (negado) return negado

  try {
    const corpo = await req.json().catch(() => ({}))
    const avisoId = typeof corpo?.avisoId === 'string' ? corpo.avisoId.trim() : ''
    const alvo = typeof corpo?.aluno === 'string' ? corpo.aluno.trim() : ''

    if (!avisoId || !alvo) {
      return NextResponse.json({ error: 'Diga qual aviso e qual aluno.' }, { status: 400 })
    }

    const aviso = await withDb(() => prisma.paymentNotice.findUnique({
      where: { id: avisoId },
      select: { id: true, email: true, studentId: true, appliedAt: true },
    }))
    if (!aviso) {
      return NextResponse.json({ error: 'Esse aviso não existe mais.' }, { status: 404 })
    }
    // Só o que está SEM DONO. Um aviso já ligado a uma conta é a assinatura
    // daquela pessoa, e remendar por cima dela criaria o problema que a lista
    // de "pagamentos sem dono" existe para evitar.
    if (aviso.studentId) {
      return NextResponse.json({ error: 'Esse pagamento já é de um aluno.' }, { status: 409 })
    }

    // Por e-mail ou por id, nesta ordem: o e-mail é o que eu tenho na conversa
    // com a pessoa, e o id é o que eu copio da lista quando o e-mail confunde.
    const aluno = alvo.includes('@')
      ? await withDb(() => prisma.student.findUnique({
          where: { email: normaliseEmail(alvo) },
          select: { id: true, name: true, email: true },
        }))
      : await withDb(() => prisma.student.findUnique({
          where: { id: alvo },
          select: { id: true, name: true, email: true },
        }))

    if (!aluno) {
      return NextResponse.json({ error: 'Não achei aluno com esse e-mail ou id.' }, { status: 404 })
    }

    // O mesmo caminho do cadastro e do botão "já paguei": um só, para o e-mail
    // de acesso liberado e o estado do plano saírem iguais em todos eles. A
    // carta vai para o endereço que PAGOU — é onde a pessoa espera a confirmação
    // da compra, e é o endereço que ela me deu.
    const aplicado = await aplicarPagamentoPendente(aviso.email, aluno.id, { provado: true })

    if (!aplicado) {
      return NextResponse.json({ error: 'Esse aviso não tinha nada para aplicar.' }, { status: 409 })
    }

    return NextResponse.json({
      ok: true,
      aluno: { id: aluno.id, nome: aluno.name, email: aluno.email },
      plano: aplicado.plan,
      estado: aplicado.planStatus,
      valendo: liberouAcesso(aplicado),
    })
  } catch {
    return NextResponse.json({ error: 'Não deu para vincular.' }, { status: 500 })
  }
}
