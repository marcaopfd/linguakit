import { NextRequest, NextResponse } from 'next/server'
import { callerKey, isLockedOut, noteFailure, noteSuccess } from '@/lib/rate-limit'
import { DURACAO_DA_SESSAO, emitirSessaoDeProfessor, igualEmTempoConstante } from '@/lib/auth'

export async function POST(req: NextRequest) {
  // Corpo que não é JSON lançava daqui sem ninguém pegar, e a rota devolvia
  // 500 — um erro de servidor para um pedido malformado.
  let password: unknown
  try {
    ({ password } = await req.json())
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }

  if (!process.env.TEACHER_PASSWORD || !process.env.SESSION_SECRET) {
    return NextResponse.json({ error: 'Server not configured' }, { status: 500 })
  }

  // This one password opens every student's record, so it is the one most
  // worth slowing down.
  const key = callerKey(req, 'teacher-login')
  if (isLockedOut(key)) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }

  // Em tempo constante: `!==` sai no primeiro byte diferente, e a diferença
  // de tempo deixa adivinhar a senha caractere a caractere. O limite de
  // tentativas acima já torna isso difícil; as duas coisas juntas tornam
  // inútil.
  if (typeof password !== 'string' || !igualEmTempoConstante(password, process.env.TEACHER_PASSWORD)) {
    await noteFailure(key)
    return NextResponse.json({ error: 'Wrong password' }, { status: 401 })
  }

  noteSuccess(key)

  // O cookie leva um token ASSINADO, não o segredo. Ver lib/auth.ts: o
  // cookie era o próprio SESSION_SECRET, e quem o lesse uma vez levava a
  // chave do servidor em vez de uma credencial descartável.
  const res = NextResponse.json({ ok: true })
  res.cookies.set('lk_session', await emitirSessaoDeProfessor(process.env.SESSION_SECRET), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: DURACAO_DA_SESSAO / 1000,
    path: '/',
  })
  return res
}
