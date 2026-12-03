import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { isTeacher } from '@/lib/auth'
import { prisma, withDb } from '@/lib/db'
import { STUDENT_COOKIE, podeAgirComo, sessaoDoAluno, sessaoDoToken } from '@/lib/student-auth'

/**
 * O portão do aluno, numa chamada.
 *
 * `podeAgirComo` em lib/student-auth.ts é a REGRA, e está certa desde que foi
 * escrita: para quem tem senha o link /learn/<id> não basta; para quem não
 * tem, o link é tudo o que existe. O problema nunca foi a regra — era que só
 * três rotas perguntavam por ela. As outras liam o studentId do corpo ou da
 * query e confiavam.
 *
 * O que isso custava, em concreto: `GET /api/students/<id>` devolvia nome,
 * E-MAIL, plano, data de renovação, resultado do teste e o histórico de
 * aulas, sem conferir nada. O id circula em histórico de navegador, print e
 * grupo de WhatsApp — e valia inclusive contra quem criou conta com senha,
 * que é exatamente o caso em que a regra diz que o link não basta.
 *
 * A dança era sempre a mesma — buscar o `password` do aluno, perguntar a
 * `podeAgirComo`, devolver 403 — e oito linhas repetidas em nove arquivos é
 * como oito delas acabam diferentes. Agora é uma chamada, no formato de
 * `requireTeacher`: devolve a resposta de recusa, ou `null` para seguir.
 *
 * Mora aqui, e não em student-auth.ts, porque precisa do banco. A regra
 * continua pura lá, testável sem subir nada.
 */
export async function negarSeNaoForOAluno(
  req: NextRequest,
  studentId: string,
): Promise<NextResponse | null> {
  let aluno: { password: string | null; sessionVersion: number } | null
  try {
    aluno = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { password: true, sessionVersion: true },
    }))
  } catch {
    // Banco fora do ar não é permissão concedida.
    return NextResponse.json({ error: 'Não foi possível conferir agora.' }, { status: 503 })
  }

  // Aluno inexistente responde 403, e não 404, de propósito: senão esta rota
  // vira um jeito de descobrir quais ids existem, um pedido por vez.
  if (!aluno) return recusa()

  if (podeAgirComo({
    sessao: sessaoDoAluno(req),
    studentId,
    temSenha: aluno.password !== null,
    geracaoAtual: aluno.sessionVersion,
  })) {
    return null
  }

  return recusa()
}

/**
 * `precisaEntrar` existe para a tela saber o que fazer.
 *
 * Quem cai aqui quase sempre é um aluno de verdade, com senha, cujo cookie
 * expirou ou que abriu o próprio link noutro aparelho. Mandar "sem acesso" e
 * parar seria tratá-lo como invasor; com este campo o portal manda para
 * /entrar, que é onde ele resolve em dez segundos.
 */
function recusa(): NextResponse {
  return NextResponse.json({ error: 'Sem acesso.', precisaEntrar: true }, { status: 403 })
}

/**
 * O mesmo portão, para uma PÁGINA de servidor.
 *
 * Existe porque fechar só as rotas criaria um buraco novo e silencioso: um
 * aluno com senha e sem sessão — cookie expirado, outro aparelho — abriria um
 * link direto de lição, estudaria normalmente, e cada `POST` de progresso
 * seria recusado sem que a tela dissesse nada. Ele perderia a aula sem saber.
 *
 * Mandar para /entrar é o certo e é o esperado: ele TEM senha, e resolve em
 * dez segundos. Quem não tem senha passa direto, porque para essa pessoa o
 * link é a única credencial que existe — a mesma regra, lida do outro lado.
 *
 * Devolve `true` quando a página deve mandar para /entrar. Quem chama é que
 * redireciona, porque `redirect()` funciona lançando e isto precisa poder ser
 * chamado de dentro de um `try`.
 */
export async function precisaEntrarNaConta(studentId: string): Promise<boolean> {
  const token = (await cookies()).get(STUDENT_COOKIE)?.value ?? null

  let aluno: { password: string | null; sessionVersion: number } | null
  try {
    aluno = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { password: true, sessionVersion: true },
    }))
  } catch {
    // Banco fora do ar: deixa a página seguir e falhar como já falhava. Mandar
    // para /entrar aqui tiraria do ar o curso inteiro de quem nem senha tem.
    return false
  }
  if (!aluno) return false

  return !podeAgirComo({
    sessao: sessaoDoToken(token),
    studentId,
    temSenha: aluno.password !== null,
    geracaoAtual: aluno.sessionVersion,
  })
}

/**
 * Quem pode baixar material do curso em PDF.
 *
 * O QUE ERA: `mayReadCourse`, em lib/auth.ts, que perguntava se o id vindo em
 * `?s=` EXISTIA. Só isso. Então um id de aluno — qualquer um, inclusive o do
 * próprio curioso, inclusive um colado de um print — abria as cem unidades em
 * PDF dos dois cursos. A régua certa já estava escrita ao lado, em
 * `podeAgirComo`: para quem tem senha, o link não basta.
 *
 * O PROFESSOR PASSA PRIMEIRO, e por isso esta função existe em vez de uma
 * chamada direta a `negarSeNaoForOAluno`: ele precisa abrir o material de
 * qualquer aluno — e, no caso do Kit de bolso, sem aluno nenhum. Antes, como
 * a rota do kit cobrava plano antes de olhar quem era, o professor nunca
 * conseguia baixar o próprio produto.
 *
 * Devolve a resposta de recusa, ou `null` para seguir — o formato de
 * `requireTeacher` e de `negarSeNaoForOAluno`.
 */
export async function negarSeNaoPuderLerOCurso(
  req: NextRequest,
): Promise<NextResponse | null> {
  if (await isTeacher(req)) return null

  const studentId = new URL(req.url).searchParams.get('s')
  // 401 e não 403: aqui ninguém se identificou, então o certo é "entre", e não
  // "você não pode".
  if (!studentId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  return negarSeNaoForOAluno(req, studentId)
}
