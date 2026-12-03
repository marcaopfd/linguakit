import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { callerKey, isLockedOut, noteFailure, noteSuccess } from '@/lib/rate-limit'
import { LIMITE_DA_SENHA, RECADO_DA_SENHA_NOVA, senhaServe } from '@/lib/senha'
import { hashPassword, podeAgirComo, sessaoDoAluno, setStudentCookie, verifyPassword } from '@/lib/student-auth'

/**
 * Trocar a senha, sabendo a senha.
 *
 * Quem prova ser o dono: a sessão deste navegador, ou a senha atual. O link
 * /learn/<id> NÃO serve, de propósito — ele já é a chave de ler o curso, e
 * aceitar ele aqui transformaria um link compartilhado por descuido em tomar
 * a conta de alguém. É a mesma regra que o /claim já segue ao recusar pôr
 * senha numa conta que já tem uma.
 */
export async function POST(req: NextRequest) {
  let corpo: { studentId?: unknown; atual?: unknown; nova?: unknown }
  try {
    corpo = await req.json()
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }

  const { studentId, atual, nova } = corpo
  if (typeof studentId !== 'string' || !studentId) {
    return NextResponse.json({ error: 'Falta o aluno.' }, { status: 400 })
  }
  if (!senhaServe(nova)) {
    return NextResponse.json({ error: RECADO_DA_SENHA_NOVA }, { status: 400 })
  }

  const chave = callerKey(req, 'troca-senha')
  if (isLockedOut(chave)) {
    return NextResponse.json({ error: 'Muitas tentativas. Espere alguns minutos.' }, { status: 429 })
  }

  try {
    const student = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, password: true, sessionVersion: true },
    }))
    if (!student) return NextResponse.json({ error: 'Aluno não encontrado.' }, { status: 404 })

    const temSessao = podeAgirComo({
      sessao: sessaoDoAluno(req),
      studentId,
      // `temSenha: true` força a pergunta a ser só sobre a SESSÃO: o link
      // /learn/<id> não entra nesta rota, e esta variável existe para o caso
      // de quem ainda não tem senha, logo abaixo.
      temSenha: true,
      geracaoAtual: student.sessionVersion,
    })
    // O teto vale também para a senha ATUAL: `verifyPassword` roda
    // `scryptSync`, que é síncrono, e derivar hash de alguns megabytes para
    // depois dizer "incorreta" é o servidor parado de graça.
    const senhaConfere = typeof atual === 'string'
      && atual.length <= LIMITE_DA_SENHA
      && verifyPassword(atual, student.password)

    /**
     * QUEM JÁ TEM SENHA PRECISA DIZÊ-LA, mesmo com a sessão na mão.
     *
     * Antes a sessão bastava, e isso transformava um cookie emprestado numa
     * tomada de conta permanente: quem pegasse o celular destravado, ou o
     * computador da biblioteca que ficou logado, trocava a senha e o dono
     * perdia o acesso — sem nunca ter dado a senha a ninguém. Pedir a atual
     * é o que separa "entrou na sessão" de "é o dono".
     *
     * Quem ainda NÃO tem senha continua passando só com a sessão ou com o
     * link: é o cadastro, o momento em que ele está criando a primeira. Não
     * há segredo anterior para provar.
     */
    const temSenha = student.password !== null
    const autorizado = temSenha ? senhaConfere : (temSessao || senhaConfere)

    if (!autorizado) {
      await noteFailure(chave)
      return NextResponse.json({
        error: temSenha ? 'Senha atual incorreta.' : 'Sem acesso a esta conta.',
      }, { status: 401 })
    }

    /**
     * A senha nova DERRUBA as sessões antigas.
     *
     * A sessão do aluno é um token assinado e sem estado, válido noventa
     * dias. Sem subir a geração, trocar a senha não fechava porta nenhuma:
     * o cookie que alguém copiou antes seguia entrando até vencer. E trocar
     * a senha é, quase sempre, o que a pessoa faz justamente porque acha que
     * alguém entrou.
     */
    const depois = await withDb(() => prisma.student.update({
      where: { id: studentId },
      data: { password: hashPassword(nova), sessionVersion: { increment: 1 } },
      select: { sessionVersion: true },
    }))
    noteSuccess(chave)

    // E um cookie novo para ESTE navegador, senão quem acabou de trocar a
    // senha seria a primeira pessoa expulsa pela própria troca.
    const res = NextResponse.json({ ok: true })
    setStudentCookie(res, studentId, depois.sessionVersion)
    return res
  } catch {
    return NextResponse.json({ error: 'Não foi possível trocar a senha.' }, { status: 500 })
  }
}
