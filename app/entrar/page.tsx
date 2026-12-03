import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { STUDENT_COOKIE, podeAgirComo, sessaoDoToken } from '@/lib/student-auth'
import { prisma, withDb } from '@/lib/db'
import EntrarView from './view'

/**
 * Quem já está dentro não precisa entrar de novo.
 *
 * /entrar é o `start_url` do atalho instalado (app/manifest.ts): toda vez que
 * a pessoa abria o LinguaKit da tela de início do telefone, ela caía num
 * formulário de e-mail e senha — mesmo com a sessão de trinta dias viva no
 * aparelho. O aplicativo instalado parecia pedir login a cada abertura.
 *
 * A régua é `podeAgirComo`, a MESMA que /learn usa para mandar alguém para
 * cá (lib/student-guard.ts, `precisaEntrarNaConta`). Com qualquer régua mais
 * frouxa — "existe cookie" — o par viraria um pingue-pongue: /entrar manda
 * para o curso, o curso manda de volta, e a pessoa fica presa entre os dois.
 *
 * Duas condições, e as duas importam:
 *
 *   - O ALUNO EXISTE. A régua do /learn devolve "pode seguir" quando não
 *     acha o aluno, porque lá o certo é a página 404 normal. Aqui isso
 *     mandaria quem tem um cookie velho — conta apagada, banco trocado —
 *     para um 404 em vez do formulário que ela veio usar.
 *   - A SESSÃO VALE para ele: senha trocada ou sessão revogada derrubam a
 *     geração, e então o formulário é exatamente o que tem de aparecer.
 *
 * Banco fora do ar cai no `catch` e mostra o formulário. É o padrão certo:
 * entrar com e-mail e senha é a única coisa nesta tela que não depende de
 * acertar quem a pessoa já é. E o `redirect()` fica FORA do `try`, porque
 * ele funciona lançando um erro `NEXT_REDIRECT` — dentro, o `catch` do banco
 * engoliria o próprio redirecionamento.
 */
export default async function StudentLoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams
  const sessao = sessaoDoToken((await cookies()).get(STUDENT_COOKIE)?.value)

  let dentro = false
  if (sessao) {
    try {
      const aluno = await withDb(() => prisma.student.findUnique({
        where: { id: sessao.studentId },
        select: { password: true, sessionVersion: true },
      }))
      dentro = aluno !== null && podeAgirComo({
        sessao,
        studentId: sessao.studentId,
        temSenha: aluno.password !== null,
        geracaoAtual: aluno.sessionVersion,
      })
    } catch {
      dentro = false
    }
  }

  if (dentro && sessao) {
    redirect(next === 'assinar'
      ? `/learn/${sessao.studentId}/assinar`
      : `/learn/${sessao.studentId}`)
  }

  return <EntrarView />
}
