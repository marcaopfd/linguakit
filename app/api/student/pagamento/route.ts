import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { aplicarPagamentoPendente, avisoSemDonoEsperando, liberouAcesso } from '@/lib/pagamento'
import { assinaturaValendo } from '@/lib/plano'
import { negarSeNaoForOAluno } from '@/lib/student-guard'

/**
 * "Já paguei e não liberou."
 *
 * Procura um aviso da Kiwify guardado para o e-mail desta conta e o aplica.
 * Isso cobre o caso de quem comprou antes de se cadastrar e o de quem se
 * cadastrou enquanto o aviso ainda estava a caminho.
 *
 * O que esta rota pode fazer é estreito de propósito — só aplica um pagamento
 * que já estava registrado NO E-MAIL daquela conta, e não cria acesso nenhum
 * que a Kiwify não tenha avisado antes. Mesmo assim passa por
 * `negarSeNaoForOAluno`, como todas as outras: ela mexe no plano de uma
 * conta, e a régua é uma só.
 */
export async function POST(req: NextRequest) {
  let studentId: unknown
  try {
    ({ studentId } = await req.json())
  } catch {
    return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  }
  if (typeof studentId !== 'string' || !studentId) {
    return NextResponse.json({ error: 'Falta o aluno.' }, { status: 400 })
  }

  try {
    /*
     * O PORTÃO PRIMEIRO, antes de qualquer coisa que diga se este id existe.
     *
     * `negarSeNaoForOAluno` responde 403 para id inexistente de propósito, com
     * esse comentário escrito ao lado — e esta rota desfazia isso buscando o
     * aluno antes e devolvendo 404. Dois códigos diferentes é um oráculo: um
     * pedido por id, e dá para separar os ids que existem dos que não.
     */
    const negado = await negarSeNaoForOAluno(req, studentId)
    if (negado) return negado

    const student = await withDb(() => prisma.student.findUnique({
      where: { id: studentId as string },
      select: { id: true, email: true, plan: true, planStatus: true, renewsAt: true },
    }))
    if (!student) return NextResponse.json({ error: 'Sem acesso.' }, { status: 403 })

    /*
     * JÁ ESTÁ VALENDO: o webhook aplicou direto no aluno e não deixou aviso
     * pendente nenhum para esta rota achar.
     *
     * É a corrida comum, não a rara: /obrigado abre, renderiza "esperando", e
     * o aviso da Kiwify chega um segundo depois. Daí em diante a tela batia
     * aqui seis vezes, recebia `encontrado: false` nas seis — porque não há o
     * que aplicar, o plano já está no aluno — e terminava dizendo a quem
     * acabou de pagar que o pagamento não foi encontrado.
     */
    if (assinaturaValendo(student)) {
      return NextResponse.json({ ok: true, encontrado: true, plano: student.plan })
    }

    // Sem e-mail não há como casar: a Kiwify avisa por e-mail de quem comprou.
    if (!student.email) {
      return NextResponse.json({ ok: true, encontrado: false, semEmail: true })
    }

    const aplicado = await aplicarPagamentoPendente(student.email, student.id)
    /*
     * ACHOU NÃO É O MESMO QUE LIBEROU.
     *
     * O aviso que estava esperando pode ser um cancelamento ou um reembolso —
     * quem pagou com outro e-mail, nunca criou a conta e pediu o dinheiro de
     * volta deixa os dois avisos guardados. Aplicá-lo é certo; dizer à tela
     * que "o plano foi liberado" é mentira, e a tela acreditava.
     */
    const valendo = liberouAcesso(aplicado)

    /*
     * "ACHEI, E NÃO É SEU ATÉ VOCÊ PROVAR" não é "não achei nada".
     *
     * `aplicarPagamentoPendente` sem prova ignora os avisos sem dono — é o
     * portão que impede alguém de criar conta com o e-mail de um comprador e
     * levar o plano por este botão (medido: `encontrado: true`, plano anual,
     * numa conta que nunca viu o e-mail). Mas quem pagou de verdade e criou a
     * conta digitando o e-mail cai aqui também, e dizer a essa pessoa
     * "nenhum pagamento à espera para ana@exemplo.com" seria a mesma mentira
     * do commit fd6f460, pelo avesso.
     *
     * Então a tela recebe `compraSemConta` e aponta o caminho que existe: o
     * link do e-mail "recebi o seu pagamento, falta criar a conta", que leva o
     * token assinado e vale trinta dias. Esse e-mail já está na caixa dela —
     * saiu no instante da compra.
     *
     * E NÃO reenviamos nada daqui. O reenvio parece gentil e é um amplificador
     * de phishing: quem tomou o e-mail da vítima pediria, a cada clique, que o
     * servidor mandasse para a caixa DELA um link que, clicado, entrega o plano
     * para a conta do ladrão. O token que existe é o da compra, mandado antes
     * de qualquer um saber que houve compra. Esse é o ponto dele.
     */
    if (!valendo && await avisoSemDonoEsperando(student.email)) {
      return NextResponse.json({ ok: true, encontrado: false, compraSemConta: true })
    }

    return NextResponse.json({
      ok: true,
      encontrado: valendo,
      plano: valendo ? aplicado!.plan : null,
    })
  } catch {
    return NextResponse.json({ error: 'Não foi possível conferir agora.' }, { status: 500 })
  }
}
