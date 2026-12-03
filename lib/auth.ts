import { NextRequest, NextResponse } from 'next/server'

/**
 * A sessão do professor.
 *
 * O QUE ERA: o cookie `lk_session` guardava o `SESSION_SECRET` em texto
 * puro, e entrar era comparar um com o outro. Três problemas, e o primeiro
 * é o que importa:
 *
 * 1. O COOKIE ERA O SEGREDO. Quem o lesse uma vez — um backup, um log, uma
 *    extensão do navegador, o XSS que existia em /duvidas até agora — levava
 *    a chave do servidor, não uma credencial descartável. Trocar a senha do
 *    professor não invalidava nada, porque a senha não entrava na conta.
 *
 * 2. NÃO VENCIA. O `maxAge` do cookie é instrução para o navegador, não para
 *    nós: um cookie copiado e reenviado com curl valia para sempre.
 *
 * 3. A comparação da senha era `!==`, que sai no primeiro byte diferente.
 *
 * O QUE É AGORA: `teacher.<vencimento>.<assinatura>`, com HMAC-SHA256 numa
 * chave derivada do `SESSION_SECRET`. O segredo nunca sai do servidor, o
 * vencimento viaja assinado dentro do token, e as comparações são de tempo
 * constante.
 *
 * WEB CRYPTO, E NÃO `node:crypto`, porque o `proxy.ts` roda no edge e não
 * tem o módulo de node. É a mesma razão de `mayReadCourse` importar o Prisma
 * lá dentro em vez de no topo.
 *
 * EFEITO COLATERAL DO DEPLOY: todo cookie antigo deixa de valer, porque não
 * tem assinatura. Quem estava logado no painel entra de novo, uma vez.
 */

const EM_BYTES = new TextEncoder()

/** Trinta dias, igual ao que o cookie já pedia ao navegador. */
export const DURACAO_DA_SESSAO = 60 * 60 * 24 * 30 * 1000

function base64url(bytes: ArrayBuffer): string {
  let texto = ''
  for (const b of new Uint8Array(bytes)) texto += String.fromCharCode(b)
  return btoa(texto).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function assinar(mensagem: string, segredo: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    'raw',
    EM_BYTES.encode(segredo),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return base64url(await crypto.subtle.sign('HMAC', chave, EM_BYTES.encode(mensagem)))
}

/**
 * Compara sem entregar onde as duas diferem.
 *
 * `===` em string sai no primeiro caractere diferente, e a diferença de
 * tempo deixa adivinhar a assinatura byte a byte. Aqui o laço percorre tudo
 * sempre. O tamanho vaza, e tudo bem: as duas são sempre do mesmo tamanho.
 */
export function igualEmTempoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diferenca = 0
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diferenca === 0
}

/** O token que vai no cookie depois de uma entrada válida. */
export async function emitirSessaoDeProfessor(
  segredo: string,
  agora: number = Date.now(),
): Promise<string> {
  const corpo = `teacher.${agora + DURACAO_DA_SESSAO}`
  return `${corpo}.${await assinar(corpo, segredo)}`
}

/** Se este token foi emitido por nós e ainda não venceu. */
export async function sessaoDeProfessorValida(
  token: string | undefined,
  segredo: string | undefined,
  agora: number = Date.now(),
): Promise<boolean> {
  if (!token || !segredo) return false

  const partes = token.split('.')
  if (partes.length !== 3 || partes[0] !== 'teacher') return false

  const vencimento = Number(partes[1])
  if (!Number.isFinite(vencimento)) return false

  // A assinatura primeiro: sem ela o vencimento é um número que qualquer um
  // escreve, e responder "venceu" a um token forjado já conta uma coisa.
  const esperada = await assinar(`teacher.${partes[1]}`, segredo)
  if (!igualEmTempoConstante(esperada, partes[2])) return false

  return vencimento > agora
}

/**
 * Teacher session check.
 *
 * The proxy already gates most pages, but Next's docs are explicit that proxy
 * is an optimistic check only — every sensitive route handler must verify on
 * its own. See node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md
 */
export async function isTeacher(req: NextRequest): Promise<boolean> {
  return sessaoDeProfessorValida(req.cookies.get('lk_session')?.value, process.env.SESSION_SECRET)
}

/** Returns a 401 response when the request is not an authenticated teacher. */
export async function requireTeacher(req: NextRequest): Promise<NextResponse | null> {
  if (await isTeacher(req)) return null
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

/**
 * Whether this request may read course material.
 *
 * The unit PDFs used to be open to anyone who guessed the URL, which is the
 * whole curriculum — a hundred units across both courses — given away to
 * someone who never made an account. A learner reaches them from inside a
 * lesson, so their id comes along in the query; a teacher has the session.
 */
export async function mayReadCourse(req: NextRequest): Promise<boolean> {
  if (await isTeacher(req)) return true

  const studentId = new URL(req.url).searchParams.get('s')
  if (!studentId) return false

  // Imported here so the module stays usable from the edge proxy, which must
  // not pull in Prisma.
  const { prisma, withDb } = await import('./db')
  const student = await withDb(() => prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true },
  }))
  return Boolean(student)
}

/**
 * O mesmo portão, para um Server Component.
 *
 * Por que existe, se o `proxy.ts` já barra /painel e /students: a doc do
 * próprio Next diz que o proxy é checagem OTIMISTA, e que cada rota sensível
 * confere por conta — está citado em `mayReadCourse`, logo acima. As rotas
 * de API já conferem com `requireTeacher`; as PÁGINAS não conferiam nenhuma,
 * e dependiam inteiramente de o `matcher` do proxy continuar casando. Um
 * ajuste no matcher, uma rota nova fora da lista de prefixos, ou um rewrite
 * que não passe pelo proxy, e as telas do painel — com o nome, o e-mail e o
 * histórico de cada aluno — ficam abertas sem nada quebrar visivelmente.
 *
 * Lança o `redirect`, como o `precisaEntrarNaConta` do lado do aluno: numa
 * página o certo é mandar para o login, não devolver JSON.
 */
export async function precisaSerProfessor(de: string): Promise<void> {
  const { cookies } = await import('next/headers')
  const { redirect } = await import('next/navigation')

  const biscoito = (await cookies()).get('lk_session')?.value
  if (await sessaoDeProfessorValida(biscoito, process.env.SESSION_SECRET)) return

  redirect(`/login?from=${encodeURIComponent(de)}`)
}
