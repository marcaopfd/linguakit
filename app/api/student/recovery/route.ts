import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { callerKey, isLockedOut, noteFailure, noteSuccess } from '@/lib/rate-limit'
import { gerarCodigo, hashDoCodigo } from '@/lib/recovery'
import { LIMITE_DA_SENHA } from '@/lib/senha'
import { podeAgirComo, sessaoDoAluno, verifyPassword } from '@/lib/student-auth'

/**
 * Gera um código de recuperação novo e o devolve UMA vez.
 *
 * O que sai daqui em claro não existe em lugar nenhum depois: o banco guarda
 * só o hash. Gerar outro invalida o anterior, que é o que se quer de quem
 * acha que o papel velho se perdeu.
 *
 * Mesma prova de dono da troca de senha: sessão deste navegador, ou a senha.
 * O link do curso não basta — senão quem recebesse o link conseguiria um
 * código e, com ele, a conta inteira.
 */
export async function POST(req: NextRequest) {
  let corpo: { studentId?: unknown; senha?: unknown }
  try {
    corpo = await req.json()
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }

  const { studentId, senha } = corpo
  if (typeof studentId !== 'string' || !studentId) {
    return NextResponse.json({ error: 'Falta o aluno.' }, { status: 400 })
  }

  const chave = callerKey(req, 'codigo-recuperacao')
  if (isLockedOut(chave)) {
    return NextResponse.json({ error: 'Muitas tentativas. Espere alguns minutos.' }, { status: 429 })
  }

  try {
    const student = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, email: true, password: true, sessionVersion: true },
    }))
    if (!student) return NextResponse.json({ error: 'Aluno não encontrado.' }, { status: 404 })
    if (!student.email) {
      return NextResponse.json(
        { error: 'Esta conta ainda não existe. Crie a conta primeiro.' },
        { status: 400 },
      )
    }

    // Sessão de geração vencida não gera código novo: um código de
    // recuperação é a chave da conta inteira, e o cookie de quem foi
    // derrubado por uma troca de senha não pode pedir outra chave.
    const temSessao = podeAgirComo({
      sessao: sessaoDoAluno(req),
      studentId,
      temSenha: true,
      geracaoAtual: student.sessionVersion,
    })
    const senhaConfere = typeof senha === 'string'
      && senha.length <= LIMITE_DA_SENHA
      && verifyPassword(senha, student.password)

    /**
     * QUEM JÁ TEM SENHA PRECISA DIZÊ-LA, mesmo com a sessão na mão.
     *
     * É a regra que /api/student/password já segue, com o motivo escrito ao
     * lado — e esta rota a contornava inteira. Um código de recuperação
     * troca a senha SEM SABER a antiga (ver recovery/reset), então aceitar a
     * sessão sozinha aqui dava, a quem tivesse só o cookie, o caminho que a
     * outra rota lhe nega: pede código, reseta a senha, sobe a geração — e o
     * dono perde a própria conta sem nunca ter dado a senha a ninguém. O
     * celular destravado, o computador da biblioteca que ficou logado.
     *
     * Quem ainda NÃO tem senha não chega até aqui: sem e-mail a rota já
     * recusou acima, e conta com e-mail e sem senha não existe (o cadastro e
     * o /claim gravam os dois juntos). O galho fica de pé de qualquer forma,
     * porque a regra tem de ser legível sem essa prova.
     */
    const temSenha = student.password !== null
    const autorizado = temSenha ? senhaConfere : (temSessao || senhaConfere)
    if (!autorizado) {
      await noteFailure(chave)
      return NextResponse.json({
        error: temSenha ? 'Senha incorreta.' : 'Sem acesso a esta conta.',
      }, { status: 401 })
    }

    const codigo = gerarCodigo()
    await withDb(() => prisma.student.update({
      where: { id: studentId },
      data: { recoveryCode: hashDoCodigo(codigo), recoveryCodeAt: new Date() },
    }))
    noteSuccess(chave)

    return NextResponse.json({ ok: true, codigo })
  } catch {
    return NextResponse.json({ error: 'Não foi possível gerar o código.' }, { status: 500 })
  }
}
