import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { aplicarPagamentoPendente } from '@/lib/pagamento'
import { assinaturaValendo } from '@/lib/plano'
import { callerKey, isLockedOut, noteFailure, noteSuccess } from '@/lib/rate-limit'
import { LIMITE_DA_SENHA } from '@/lib/senha'
import { normaliseEmail, setStudentCookie, verifyPassword } from '@/lib/student-auth'

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json()
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return NextResponse.json({ error: 'Informe e-mail e senha.' }, { status: 400 })
    }

    // Senha maior que o teto nem chega ao `scryptSync`, que é síncrono: a
    // resposta é a mesma de senha errada, para não contar nada, mas sem o
    // servidor derivar hash de megabytes antes de dizer isso.
    if (password.length > LIMITE_DA_SENHA) {
      return NextResponse.json({ error: 'E-mail ou senha incorretos.' }, { status: 401 })
    }

    const key = callerKey(req, 'student-login')
    if (isLockedOut(key)) {
      return NextResponse.json(
        { error: 'Muitas tentativas. Tente de novo em alguns minutos.' },
        { status: 429 },
      )
    }

    const student = await withDb(() => prisma.student.findUnique({
      where: { email: normaliseEmail(email) },
    }))

    // Same message either way, so the response cannot be used to discover
    // which e-mail addresses have an account.
    if (!student || !verifyPassword(password, student.password)) {
      await noteFailure(key)
      return NextResponse.json({ error: 'E-mail ou senha incorretos.' }, { status: 401 })
    }

    noteSuccess(key)

    /*
     * O PAGAMENTO QUE FICOU PENDENTE, aplicado na entrada.
     *
     * O webhook responde 200 e deixa o aviso pendente quando GRAVA o dinheiro
     * mas falha ao escrever no aluno — banco dormindo, colisão em
     * billingRef. A partir daí o acesso só abre se a pessoa achar o botão
     * "já paguei e não liberou" dentro da Conta; quem não o acha conclui
     * que o site não entrega o que vendeu. Aqui ela nem fica sabendo que
     * algo falhou: entra e está aberto.
     *
     * Só para quem NÃO tem acesso valendo, que é uma consulta a mais só no
     * login de quem está no gratuito, por um índice que existe para isto
     * (PaymentNotice: email, appliedAt, createdAt). E num `try` seu: um erro
     * aqui não pode impedir ninguém de entrar na própria conta.
     */
    if (student.email && !assinaturaValendo(student)) {
      try {
        await aplicarPagamentoPendente(student.email, student.id)
      } catch { /* a Conta ainda tem o botão */ }
    }

    const res = NextResponse.json({ ok: true, studentId: student.id })
    if (!setStudentCookie(res, student.id, student.sessionVersion)) {
      return NextResponse.json({ error: 'Servidor sem SESSION_SECRET configurado.' }, { status: 500 })
    }
    return res
  } catch (err) {
    return NextResponse.json({ error: 'Não foi possível entrar.' }, { status: 500 })
  }
}
