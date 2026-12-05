import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma, withDb } from '@/lib/db'
import { emailDaCompra } from '@/lib/compra'
import { aplicarPagamentoPendente } from '@/lib/pagamento'
import { gerarCodigo, hashDoCodigo } from '@/lib/recovery'
import { RECADO_DA_SENHA, senhaServe } from '@/lib/senha'
import { hashPassword, isValidEmail, normaliseEmail, setStudentCookie } from '@/lib/student-auth'

/**
 * Turns a student created by the placement test into a real account.
 *
 * The test creates a Student with no email and no password, reachable only
 * through its /learn/<id> link. Signing up separately used to make a *second*
 * student, splitting one person's level from their login. This attaches the
 * credentials to the record they already have, keeping their test result.
 *
 * Public by studentId, like the rest of the portal: that id is the capability.
 * Claiming is refused once an account exists, so a link cannot be used to
 * overwrite someone's password.
 */
export async function POST(req: NextRequest) {
  try {
    const { studentId, email, password, newsletter, compra } = await req.json()
    // `typeof`, e não só `!studentId`: um número ou um objeto chegava até o
    // Prisma, que o recusava, e um pedido malformado virava 500.
    if (typeof studentId !== 'string' || !studentId) {
      return NextResponse.json({ error: 'Missing studentId' }, { status: 400 })
    }

    /**
     * O MESMO CONVITE DO CADASTRO, que aqui não existia.
     *
     * Esta rota transforma o aluno do teste de nível em conta, e ela também
     * aplicava o pagamento guardado — com o e-mail do formulário e nada mais.
     * Então quem fizesse o teste de nível e reivindicasse a própria conta com
     * o e-mail de um comprador levava o plano dele, exatamente como no
     * cadastro. Era a porta de trás da mesma sala.
     *
     * O token vale mais que o campo, pelo motivo de lib/compra.ts: um
     * caractere diferente e o pagamento não acha a conta. Ausente, vencido ou
     * mexido, cai no e-mail digitado — e aí a conta nasce sem plano, que é o
     * certo quando ninguém provou nada.
     */
    const convidado = emailDaCompra(typeof compra === 'string' ? compra : null)

    const cleanEmail = convidado
      ? normaliseEmail(convidado)
      : (typeof email === 'string' ? normaliseEmail(email) : '')
    if (!isValidEmail(cleanEmail)) {
      return NextResponse.json({ error: 'E-mail inválido.' }, { status: 400 })
    }
    if (!senhaServe(password)) {
      return NextResponse.json({ error: RECADO_DA_SENHA }, { status: 400 })
    }

    const student = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, email: true, password: true },
    }))
    if (!student) return NextResponse.json({ error: 'Aluno não encontrado.' }, { status: 404 })

    if (student.email || student.password) {
      return NextResponse.json(
        { error: 'Esta conta já existe. Use "Entrar" com seu e-mail e senha.' },
        { status: 409 },
      )
    }

    const optedIn = newsletter === true
    // Mesma regra do cadastro: o código nasce junto com a conta.
    const codigo = gerarCodigo()
    /**
     * A CONDIÇÃO VAI DENTRO DA ESCRITA, e não fica só no `if` acima.
     *
     * Era `findUnique` -> conferir que `email` e `password` são nulos ->
     * `update`. Entre a conferência e a escrita cabe outro pedido: dois
     * `claim` simultâneos no mesmo link passavam os dois pelo `if`, e o
     * segundo sobrescrevia a senha do primeiro. Quem perdesse a corrida
     * ficaria com uma conta no próprio e-mail e na senha de outra pessoa.
     *
     * `updateMany` com as colunas no `where` faz o banco decidir, e ele não
     * tem janela: ou a linha ainda estava livre, ou são zero linhas. O
     * `findUnique` de cima fica onde está, para dar os erros em português e
     * para não derivar um hash de senha antes de saber que o aluno existe.
     */
    const reclamados = await withDb(() => prisma.student.updateMany({
      where: { id: studentId, email: null, password: null },
      data: {
        email: cleanEmail,
        password: hashPassword(password),
        recoveryCode: hashDoCodigo(codigo),
        recoveryCodeAt: new Date(),
        newsletter: optedIn,
        newsletterAt: optedIn ? new Date() : null,
        // A conta passa a ter senha, então o link /learn/<id> deixa de
        // bastar. Subir a geração aqui fecha as sessões que o link abriu
        // antes disso — inclusive num aparelho que não é mais desta pessoa.
        sessionVersion: { increment: 1 },
      },
    }))
    if (reclamados.count === 0) {
      // Perdeu a corrida: alguém reclamou esta conta entre o `findUnique` e
      // esta escrita. A mesma resposta de quem chega depois, que é o que
      // aconteceu.
      return NextResponse.json(
        { error: 'Esta conta já existe. Use "Entrar" com seu e-mail e senha.' },
        { status: 409 },
      )
    }

    const comConta = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { sessionVersion: true },
    }))
    if (!comConta) return NextResponse.json({ error: 'Aluno não encontrado.' }, { status: 404 })

    // O mesmo encontro do cadastro: quem fez o teste, pagou, e só depois pôs
    // e-mail e senha na conta recebe o plano aqui. E pelo mesmo motivo de lá,
    // uma falha aqui não pode derrubar a conta que já foi gravada.
    let pago = null
    try {
      pago = await aplicarPagamentoPendente(cleanEmail, studentId, { provado: Boolean(convidado) })
    } catch { /* recuperável em "já paguei e não liberou" */ }

    const res = NextResponse.json({ ok: true, studentId, plano: pago?.plan ?? null, codigo })
    if (!setStudentCookie(res, studentId, comConta.sessionVersion)) {
      return NextResponse.json({ error: 'Servidor sem SESSION_SECRET configurado.' }, { status: 500 })
    }
    return res
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: 'Já existe uma conta com esse e-mail.' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Não foi possível criar a conta.' }, { status: 500 })
  }
}
