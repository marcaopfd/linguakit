import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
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
    const res = NextResponse.json({ ok: true, studentId: student.id })
    if (!setStudentCookie(res, student.id, student.sessionVersion)) {
      return NextResponse.json({ error: 'Servidor sem SESSION_SECRET configurado.' }, { status: 500 })
    }
    return res
  } catch (err) {
    return NextResponse.json({ error: 'Não foi possível entrar.' }, { status: 500 })
  }
}
