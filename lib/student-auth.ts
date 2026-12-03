import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

export const STUDENT_COOKIE = 'lk_student'
const MAX_AGE_SECONDS = 60 * 60 * 24 * 90 // 90 days
const KEY_LENGTH = 64

/**
 * Password storage uses Node's built-in scrypt — no extra dependency, and it is
 * a memory-hard KDF, so it stays expensive to brute-force. Node's crypto module
 * is unavailable on the Edge runtime, so everything here must run inside a
 * route handler (Node.js runtime), never in proxy.ts.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, KEY_LENGTH).toString('hex')
  return `scrypt:${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false
  const [scheme, salt, hash] = stored.split(':')
  if (scheme !== 'scrypt' || !salt || !hash) return false

  const expected = Buffer.from(hash, 'hex')
  const actual = scryptSync(password, salt, expected.length)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

/**
 * A sessão que um cookie carrega: quem, e de que geração.
 *
 * `geracao` é a coluna `sessionVersion` do aluno no momento em que o token
 * foi emitido. Quem autoriza compara as duas — ver `podeAgirComo`.
 */
export type SessaoDoAluno = { studentId: string; geracao: number }

/** A geração de um token antigo, de antes de este campo existir. */
export const PRIMEIRA_GERACAO = 1

/**
 * Session token: "<studentId>.<expiresAt>.<geracao>.<hmac>". Stateless, so
 * there is no session table to keep, and tampering with the id, the expiry or
 * the generation invalidates the signature.
 *
 * A GERAÇÃO é o que faz a troca de senha derrubar as sessões antigas. Sem
 * ela, um token assinado valia os noventa dias inteiros aconteça o que
 * acontecer: quem copiasse o cookie seguia entrando depois da troca, e a
 * pessoa trocou a senha justamente porque desconfiou de alguém.
 */
export function createStudentToken(
  studentId: string,
  geracao: number = PRIMEIRA_GERACAO,
): string | null {
  const secret = process.env.SESSION_SECRET
  if (!secret) return null
  const payload = `${studentId}.${Date.now() + MAX_AGE_SECONDS * 1000}.${geracao}`
  return `${payload}.${sign(payload, secret)}`
}

/** A sessão deste pedido, ou null se não há cookie válido. */
export function sessaoDoAluno(req: NextRequest): SessaoDoAluno | null {
  return sessaoDoToken(req.cookies.get(STUDENT_COOKIE)?.value ?? null)
}

/**
 * A mesma leitura, para um Server Component, que lê o cookie por
 * `await cookies()` em vez de um objeto de pedido.
 */
export function sessaoDoToken(token: string | null | undefined): SessaoDoAluno | null {
  const secret = process.env.SESSION_SECRET
  if (!secret) return null
  if (!token) return null

  const cut = token.lastIndexOf('.')
  if (cut === -1) return null
  const payload = token.slice(0, cut)
  const signature = token.slice(cut + 1)

  const expected = Buffer.from(sign(payload, secret))
  const actual = Buffer.from(signature)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null

  // Exatamente duas ou três partes. Aceitar o que sobra depois seria ler
  // "1.5" como geração 1 e descartar o resto em silêncio — assinado, isso
  // nunca vem de fora, e justamente por isso é um descuido que ninguém
  // descobre. O id é um cuid, que não tem ponto.
  const partes = payload.split('.')
  if (partes.length < 2 || partes.length > 3) return null
  const [studentId, expiresAt, geracao] = partes
  if (!studentId || !expiresAt) return null
  if (Number(expiresAt) < Date.now()) return null

  // Token emitido antes de a geração existir conta como a primeira. É o que
  // faz o deploy não desconectar ninguém: a proteção começa a valer na
  // primeira troca de senha, que é quando ela é pedida.
  const n = geracao === undefined ? PRIMEIRA_GERACAO : Number(geracao)
  if (!Number.isInteger(n) || n < 1) return null

  return { studentId, geracao: n }
}

/** Só o id, para quem não autoriza nada com ele. */
export function readStudentId(req: NextRequest): string | null {
  return sessaoDoAluno(req)?.studentId ?? null
}

/** Só o id, a partir do token. */
export function readStudentIdFromToken(token: string | null | undefined): string | null {
  return sessaoDoToken(token)?.studentId ?? null
}

/**
 * Se quem está pedindo pode agir como este aluno.
 *
 * Duas identidades convivem no curso, e por boas razões:
 *
 *   - a sessão, um cookie assinado, de quem criou conta;
 *   - o próprio link /learn/<id>, que é a única credencial de quem chegou
 *     pelo teste de nível antes de existir cadastro.
 *
 * Para quem TEM senha, o link não basta. Ele circula em histórico de
 * navegador, print e grupo de WhatsApp, e o que a pessoa escreve nas aulas é
 * dela. Para quem NÃO tem senha, o link é tudo o que existe: exigir sessão
 * tiraria o acesso de quem está estudando hoje.
 *
 * E a sessão tem GERAÇÃO. `geracaoAtual` é o `sessionVersion` do aluno no
 * banco; a sessão carrega a geração de quando foi emitida. Trocar a senha
 * incrementa a coluna, e todo cookie emitido antes para de casar — é o que
 * faz "trocar a senha" significar "derrubar quem estava dentro". Os quatro
 * campos são obrigatórios de propósito: um chamador que esquecesse a geração
 * conferiria a sessão sem conferir se ela ainda vale, e um portão que parece
 * fechado é pior do que um aberto. Assim o `tsc` cobra.
 *
 * `>=` e não `==`: o cookie novo sai na MESMA resposta que incrementa a
 * coluna, e uma leitura de réplica atrasada devolveria o número antigo. Com
 * `==` a pessoa que acabou de trocar a senha seria desconectada por isso.
 * Geração maior só pode ter saído daqui — ela viaja assinada.
 *
 * Pura de propósito: quem chama busca `temSenha` e `geracaoAtual` no banco e
 * passa aqui, para esta regra poder ser testada sem subir servidor.
 */
export function podeAgirComo(
  { sessao, studentId, temSenha, geracaoAtual }: {
    sessao: SessaoDoAluno | null
    studentId: string
    temSenha: boolean
    geracaoAtual: number
  },
): boolean {
  if (sessao && sessao.studentId === studentId && sessao.geracao >= geracaoAtual) return true
  return !temSenha
}

export function setStudentCookie(res: NextResponse, studentId: string, geracao: number): boolean {
  const token = createStudentToken(studentId, geracao)
  if (!token) return false
  res.cookies.set(STUDENT_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: MAX_AGE_SECONDS,
    path: '/',
  })
  return true
}

export function clearStudentCookie(res: NextResponse) {
  res.cookies.set(STUDENT_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 })
}

/** Normalised so "Ana@Example.com " and "ana@example.com" are the same account. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * O teto da RFC 5321 para um endereço de e-mail.
 *
 * A expressão sozinha aceitava endereço de qualquer tamanho — "a" repetido
 * dez mil vezes, arroba, "b.com" passava. E este campo é ÚNICO no banco e
 * entra em toda busca de conta e em todo casamento de aviso de pagamento.
 */
export const LIMITE_DO_EMAIL = 254

export function isValidEmail(email: string): boolean {
  if (email.length > LIMITE_DO_EMAIL) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
}
