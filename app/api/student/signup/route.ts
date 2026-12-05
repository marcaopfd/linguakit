import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma, withDb } from '@/lib/db'
import { emailDaCompra } from '@/lib/compra'
import { aplicarPagamentoPendente } from '@/lib/pagamento'
import { callerKey, noteAccountCreated, tooManyAccounts } from '@/lib/rate-limit'
import { gerarCodigo, hashDoCodigo } from '@/lib/recovery'
import { limparNome } from '@/lib/nome'
import { normalizar } from '@/lib/origem'
import { RECADO_DA_SENHA, senhaServe } from '@/lib/senha'
import { hashPassword, isValidEmail, normaliseEmail, setStudentCookie } from '@/lib/student-auth'

export async function POST(req: NextRequest) {
  try {
    const { name, email, password, course, newsletter, origem, compra } = await req.json()

    // `limparNome` é a mesma régua da tela de Conta: corta em 60 caracteres
    // em vez de recusar, e junta espaço colado de fora. Antes era `name.trim()`
    // solto, ou seja, nome de qualquer tamanho entrava no banco pelo cadastro
    // e só a TROCA de nome tinha limite — a porta aberta era a de entrada.
    const nome = limparNome(name)
    if (!nome) return NextResponse.json({ error: 'Informe o seu nome.' }, { status: 400 })

    /**
     * O E-MAIL DO CONVITE VALE MAIS QUE O DO FORMULÁRIO.
     *
     * Quem chega por "recebi o seu pagamento, falta criar a conta" traz um
     * token assinado com o e-mail da compra (lib/compra.ts). Se ele confere, é
     * ele que vai para o banco — e não o que estiver digitado na tela. A tela
     * trava o campo, mas campo travado é desenho: o token é o que vale.
     *
     * É o mesmo erro que `linkDoCheckout` evita na ida, agora na volta: um
     * caractere diferente aqui e o pagamento guardado deixa de encontrar a
     * conta que acabou de nascer para recebê-lo.
     *
     * Token mexido, vencido ou ausente simplesmente não existe: cai no e-mail
     * digitado, que é o cadastro de sempre. Nunca um erro na cara de quem
     * pagou.
     */
    const convidado = emailDaCompra(typeof compra === 'string' ? compra : null)

    // Normalise before validating: a trailing space the user never sees should
    // not come back as "e-mail inválido".
    const cleanEmail = convidado
      ? normaliseEmail(convidado)
      : (typeof email === 'string' ? normaliseEmail(email) : '')
    if (!isValidEmail(cleanEmail)) return NextResponse.json({ error: 'E-mail inválido.' }, { status: 400 })
    if (!senhaServe(password)) {
      return NextResponse.json({ error: RECADO_DA_SENHA }, { status: 400 })
    }
    if (course !== 'pt' && course !== 'en') {
      return NextResponse.json({ error: 'Escolha um curso.' }, { status: 400 })
    }

    /**
     * O CONVITE TAMBÉM SERVE QUANDO A CONTA JÁ EXISTE.
     *
     * Sem isto, este era um beco: quem comprou por um link que circulou, criou
     * a conta digitando o e-mail (em vez de clicar no link que chegou), e
     * depois clicou no link do e-mail batia num 409 — "já existe uma conta com
     * esse e-mail" — e o pagamento ficava guardado para sempre. E com o portão
     * novo em `aplicarPagamentoPendente`, essa pessoa não tinha mais NENHUM
     * caminho sozinha, porque o botão da Conta também passou a exigir prova.
     * O convite é a prova; ele só não tinha onde ser usado.
     *
     * Só com token válido. Sem ele nada disto acontece — e por isso não é um
     * jeito de descobrir quais e-mails têm conta: a resposta só muda para quem
     * já esteve na caixa daquele e-mail.
     *
     * Não abre sessão: a senha desta conta é a que ela já tem, e nós não a
     * conhecemos. A tela diz "o plano entrou, agora entre".
     */
    if (convidado) {
      const existente = await withDb(() => prisma.student.findUnique({
        where: { email: cleanEmail },
        select: { id: true },
      }))
      if (existente) {
        let plano = null
        try {
          const pago = await aplicarPagamentoPendente(cleanEmail, existente.id, { provado: true })
          plano = pago?.plan ?? null
        } catch { /* o botão da Conta tenta de novo, e agora ele tem como */ }
        return NextResponse.json({ ok: true, jaTinhaConta: true, plano })
      }
    }

    const optedIn = newsletter === true
    const key = callerKey(req, 'create-account')
    if (tooManyAccounts(key)) {
      return NextResponse.json(
        { error: 'Muitos cadastros deste aparelho. Tente de novo mais tarde.' },
        { status: 429 },
      )
    }

    // O código de recuperação nasce com a conta. É a única vez que ele existe
    // em claro: a tela mostra, a pessoa guarda, e o banco fica só com o hash.
    const codigo = gerarCodigo()

    const student = await withDb(() => prisma.student.create({
      data: {
        name: nome,
        email: cleanEmail,
        password: hashPassword(password),
        course,
        newsletter: optedIn,
        newsletterAt: optedIn ? new Date() : null,
        recoveryCode: hashDoCodigo(codigo),
        recoveryCodeAt: new Date(),
        // De onde esta pessoa veio. Vem do navegador, então passa por
        // `normalizar` antes do banco: é texto de URL, e texto de URL é de
        // quem clicou, não de quem escreveu o anúncio.
        ...normalizar(origem),
      },
    }))

    noteAccountCreated(key)

    // Quem pagou antes de se cadastrar recebe o plano agora, e não na
    // renovação. O aviso da Kiwify estava guardado esperando este e-mail.
    //
    // `provado` É O TOKEN, e não o e-mail digitado. Um aviso sem dono é de
    // quem esteve na caixa daquele e-mail; sem o convite, a conta nasce free e
    // o pagamento continua esperando no painel. Ver lib/pagamento.ts.
    //
    // Protegido por um try próprio: a conta já existe neste ponto, e deixar
    // uma falha daqui cair no catch de baixo devolveria "não foi possível
    // criar a conta" para alguém cuja conta foi criada. Se isto falhar, o
    // plano se recupera depois no botão "já paguei e não liberou".
    let pago = null
    try {
      pago = await aplicarPagamentoPendente(cleanEmail, student.id, { provado: Boolean(convidado) })
    } catch { /* a conta vale mais que o plano; ele se recupera na Conta */ }

    const res = NextResponse.json({ ok: true, studentId: student.id, plano: pago?.plan ?? null, codigo })
    if (!setStudentCookie(res, student.id, student.sessionVersion)) {
      return NextResponse.json({ error: 'Servidor sem SESSION_SECRET configurado.' }, { status: 500 })
    }
    return res
  } catch (err) {
    // P2002 = unique constraint, i.e. this email already has an account.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: 'Já existe uma conta com esse e-mail.' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Não foi possível criar a conta.' }, { status: 500 })
  }
}
