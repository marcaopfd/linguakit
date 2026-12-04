import { createHmac, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma, withDb } from '@/lib/db'
import { type AvisoDaKiwify, camposDoAviso, chaveDaEntrega, idDoProduto, produtosAceitos } from '@/lib/kiwify'
import { assinaturaValendo } from '@/lib/plano'
import { normaliseEmail } from '@/lib/student-auth'
import { enviar } from '@/lib/email'
import { acessoLiberado } from '@/lib/emails/acesso-liberado'
import { faltaAConta } from '@/lib/emails/falta-a-conta'
import { tokenDaCompra } from '@/lib/compra'

export const runtime = 'nodejs'

/**
 * O aviso de pagamento da Kiwify.
 *
 * O app nunca vê cartão: a Kiwify cobra, e manda aqui o que aconteceu. Este
 * endpoint é público por necessidade — é a Kiwify que chama, não o aluno —,
 * então a assinatura HMAC é a única coisa que separa um aviso de verdade de
 * alguém liberando o plano de graça com um curl. Sem segredo configurado, o
 * endpoint recusa tudo, em vez de aceitar tudo.
 *
 * O que ele faz é pequeno de propósito: grava o aviso, acha o aluno pelo
 * e-mail da compra e escreve plano, estado e validade nele. Toda a régua de o
 * que isso abre vive em lib/plano.ts, não aqui.
 *
 * O aviso é gravado SEMPRE, mesmo quando não acha ninguém. Antes, um aviso
 * sem dono virava um 200 e sumia — e quem comprasse o plano anual antes de
 * criar a conta esperaria a renovação, um ano depois, para receber o que já
 * tinha pagado. Agora o cadastro procura esse aviso guardado.
 */

/**
 * O que cada evento da Kiwify significa para o nosso aluno.
 *
 * Os nomes são os que a Kiwify manda em `webhook_event_type`, conferidos na
 * documentação dela (docs.kiwify.com.br, webhooks/receiving) e NÃO inventados:
 * underscore, não ponto. Este mapa já esteve escrito com ponto
 * (`order.paid`, `subscription.renewed`), e o efeito era silencioso e total —
 * nenhum evento casava, todo aviso caía no galho "ignorado", e ninguém jamais
 * receberia acesso depois de pagar. Um 200 em cada entrega, e nada
 * acontecendo.
 *
 * Note que o gatilho configurado no painel tem outro nome do que o evento que
 * chega: "compra_aprovada" no painel chega aqui como `order_approved`.
 *
 * Fora da lista de propósito: `billet_created` e `pix_created` (boleto ou Pix
 * GERADO não é pago), `order_rejected` e `carrinho_abandonado`.
 */
const EVENTOS: Record<string, { plano?: string; estado: string }> = {
  order_approved: { estado: 'active' },
  subscription_renewed: { estado: 'active' },
  // Período de teste conta como acesso enquanto dura.
  subscription_trial_started: { estado: 'active' },
  subscription_canceled: { estado: 'canceled' },
  // Renovação que falhou. "canceled" aqui não tira o acesso na hora: quem tem
  // renewsAt no futuro vale até o fim do período pago (lib/plano.ts).
  subscription_late: { estado: 'canceled' },
  subscription_trial_canceled: { plano: 'free', estado: 'canceled' },
  order_refunded: { plano: 'free', estado: 'canceled' },
  chargeback: { plano: 'free', estado: 'canceled' },
}

/**
 * Quanto tempo de acesso dar quando a Kiwify diz que foi pago mas não diz até
 * quando.
 *
 * Sem data, `assinaturaValendo` trata plano pago + ativo como acesso que nunca
 * expira — ou seja, uma assinatura mensal de R$ 19,90 viraria acesso vitalício
 * se o aviso da primeira cobrança chegasse sem o objeto Subscription. Então o
 * acesso sem data é PROVISÓRIO, e se corrige sozinho: a próxima renovação
 * manda `subscription_renewed` com `next_payment` e estende.
 *
 * Isto vale porque hoje os dois planos são assinatura. Se um dia existir um
 * produto de pagamento único, ele precisa de acesso sem prazo, e esta regra
 * tem que passar a olhar se há assinatura.
 */
const DIAS_PROVISORIOS = 40

/** De "annually", "monthly" e companhia para os nossos dois planos. */
function planoDaFrequencia(frequencia: string | undefined): string | null {
  if (!frequencia) return null
  // A Kiwify tem weekly, monthly, bimonthly, quarterly, semi-annually e
  // annually. Só "annually" é o nosso anual; qualquer outra coisa recebe o
  // acesso mais curto, que é o erro que se conserta na renovação seguinte.
  return frequencia === 'annually' ? 'annual' : 'monthly'
}

function assinaturaConfere(corpo: string, enviada: string | null, segredo: string): boolean {
  if (!enviada) return false
  const esperada = createHmac('sha1', segredo).update(corpo).digest('hex')
  const a = Buffer.from(esperada)
  const b = Buffer.from(enviada.trim())
  // Comparação de tempo constante: comparar com === vaza o segredo aos poucos.
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function POST(req: NextRequest) {
  const segredo = process.env.KIWIFY_WEBHOOK_SECRET
  if (!segredo) {
    return NextResponse.json({ error: 'Webhook não configurado' }, { status: 503 })
  }

  const corpo = await req.text()
  const assinatura = new URL(req.url).searchParams.get('signature')
    ?? req.headers.get('x-kiwify-signature')

  if (!assinaturaConfere(corpo, assinatura, segredo)) {
    return NextResponse.json({ error: 'Assinatura inválida' }, { status: 401 })
  }

  let aviso: AvisoDaKiwify
  try {
    aviso = JSON.parse(corpo)
  } catch {
    return NextResponse.json({ error: 'Corpo inválido' }, { status: 400 })
  }

  const evento = aviso.webhook_event_type ?? ''
  const regra = EVENTOS[evento]
  if (!regra) {
    // Evento que não nos diz respeito. 200 de propósito: devolver erro faz a
    // Kiwify reenviar para sempre uma coisa que nunca vamos querer.
    return NextResponse.json({ ok: true, ignorado: evento })
  }

  // De qual produto veio. Ver `produtosAceitos` para por que isto nunca barra
  // uma venda por causa de um palpite.
  const produto = idDoProduto(aviso)
  /*
   * Quando não achamos o produto, anotamos os NOMES dos campos que vieram —
   * nunca os valores, que trazem o nome, o e-mail e o CPF de quem comprou.
   *
   * É a pergunta que a documentação não responde e que o painel de testes da
   * Kiwify não mostrou. Uma linha no log, e a primeira venda de verdade diz de
   * uma vez por todas como o produto chega — ou que ele não chega.
   */
  if (!produto) console.log('[kiwify] campos do aviso:', camposDoAviso(aviso))

  const aceitos = produtosAceitos()
  if (aceitos.length && produto && !aceitos.includes(produto)) {
    // 200: é venda de outro produto dele, não é erro nosso, e 500 faria a
    // Kiwify reenviar para sempre uma coisa que nunca vamos querer.
    return NextResponse.json({ ok: true, ignorado: 'outro produto' })
  }

  const email = normaliseEmail(aviso.Customer?.email ?? aviso.customer?.email ?? '')
  if (!email) return NextResponse.json({ error: 'Compra sem e-mail' }, { status: 400 })

  // O plano vem da frequência da assinatura. Sem ela, mensal: é o acesso mais
  // curto, e a renovação seguinte corrige.
  const plano = regra.plano
    ?? planoDaFrequencia(aviso.Subscription?.plan?.frequency)
    ?? 'monthly'

  const renovaEm = aviso.Subscription?.next_payment
    ? new Date(aviso.Subscription.next_payment)
    : null
  const dataBoa = renovaEm && !Number.isNaN(renovaEm.getTime()) ? renovaEm : null

  // Quem ganha acesso precisa de uma data, senão o acesso nunca expira — ver
  // DIAS_PROVISORIOS.
  const provisorio = new Date(Date.now() + DIAS_PROVISORIOS * 24 * 60 * 60 * 1000)
  const valeAte = regra.estado === 'active' ? (dataBoa ?? provisorio) : dataBoa

  /**
   * O que escrever no aluno, que não é a mesma coisa para quem entra e para
   * quem sai.
   *
   * Três casos, e os dois últimos existem por causa de uma ordem de eventos
   * que a própria documentação da Kiwify descreve: reembolsar uma cobrança de
   * assinatura CANCELA a assinatura, então depois de `order_refunded` chega um
   * `subscription_canceled`. Se esse segundo aviso reescrevesse plano e data,
   * ele devolveria "monthly" com a data de renovação no futuro — e o aluno
   * reembolsado voltaria a ter acesso, porque em lib/plano.ts data futura vale
   * mais que estado cancelado.
   *
   *   - ganhou acesso: escreve plano, estado e validade;
   *   - perdeu o dinheiro de volta (reembolso, chargeback): derruba tudo na
   *     hora, plano free e sem data;
   *   - cancelou ou atrasou: mexe SÓ no estado. O plano e a data que já estão
   *     lá é que garantem o acesso até o fim do período pago — que é o que a
   *     pessoa comprou.
   */
  const dadosDoAluno = regra.estado === 'active'
    ? { plan: plano, planStatus: regra.estado, renewsAt: valeAte, billingRef: aviso.subscription_id ?? undefined }
    : regra.plano === 'free'
      ? { plan: 'free', planStatus: regra.estado, renewsAt: null }
      : { planStatus: regra.estado }

  try {
    /**
     * Quem é o dono, se já houver um. Pelo e-mail, e se não achar, pelo id da
     * assinatura.
     *
     * O segundo caminho faltava, e o furo era silencioso: `billingRef` é
     * gravado na primeira cobrança e é único, mas nunca era LIDO. Então quem
     * trocasse o e-mail da conta depois de assinar — mudou de provedor, usou o
     * do trabalho para comprar — deixava de ser encontrado na renovação
     * seguinte. A pessoa continuaria pagando e o acesso venceria, porque o
     * aviso da renovação cairia como "sem dono".
     *
     * `name` e `plan` entram por causa do e-mail de acesso liberado: o
     * primeiro para chamar a pessoa pelo nome, o segundo para só mandar quando
     * o acesso é NOVO — ver abaixo.
     */
    const campos = {
      id: true, name: true, plan: true, planStatus: true, renewsAt: true,
    } as const
    const dono = await withDb(() => prisma.student.findFirst({
      where: { email },
      select: campos,
    })) ?? (aviso.subscription_id
      ? await withDb(() => prisma.student.findFirst({
          where: { billingRef: aviso.subscription_id },
          select: campos,
        }))
      : null)

    // O AVISO PRIMEIRO, antes de tentar aplicar.
    //
    // Esta ordem é o contrário da intuitiva, e é de propósito. Antes a escrita
    // no aluno vinha primeiro, e as duas moravam no mesmo try: qualquer erro
    // ao gravar no aluno — uma colisão de chave única em billingRef, o banco
    // dormindo — devolvia 500 e o aviso nunca era gravado. Ou seja, um pedido
    // PAGO desaparecia inteiro, e a Kiwify reenviava por dez minutos batendo
    // no mesmo erro até desistir.
    //
    // Gravado o aviso, o dinheiro está registrado mesmo que aplicá-lo falhe, e
    // "já paguei e não liberou" (lib/pagamento.ts) encontra e aplica depois,
    // porque ele procura exatamente os avisos com appliedAt nulo.
    let guardado
    try {
      guardado = await withDb(() => prisma.paymentNotice.create({
        data: {
          email,
          plan: plano,
          status: regra.estado,
          renewsAt: valeAte,
          billingRef: aviso.subscription_id ?? null,
          event: evento,
          orderId: aviso.order_id ?? null,
          deliveryKey: chaveDaEntrega(aviso, evento),
          // Gravado como vier, inclusive nulo: é a medição que diz o nome do
          // campo. Ver `produtosAceitos`.
          productId: produto,
          studentId: dono?.id ?? null,
          appliedAt: null,
        },
      }))
    } catch (err) {
      /**
       * ENTREGA REPETIDA.
       *
       * P2002 na chave única de `deliveryKey`: este mesmo evento, deste mesmo
       * pedido, já foi recebido. A doc da Kiwify diz que isso acontece —
       * reenvio automático de 1 a 10 minutos, reenvio manual no painel, e
       * nenhuma proteção contra repetição na assinatura.
       *
       * NÃO basta responder 200 e parar, e descobri isso escrevendo o 500 de
       * baixo: as duas mudanças se anulariam. Se uma revogação que falha pede
       * reenvio, e o reenvio é engolido aqui como duplicado, o reembolso nunca
       * seria aplicado — e o estado final seria PIOR do que antes, porque
       * agora haveria uma linha dizendo que o aviso chegou.
       *
       * Então o caminho certo é olhar o aviso que já existe:
       *
       *   - já aplicado (`appliedAt` preenchido) → 200 e nada mais. É o que
       *     protege contra o caso perigoso: um `order_approved` reentregue
       *     DEPOIS de um reembolso devolveria acesso a quem recebeu o dinheiro
       *     de volta;
       *   - ainda pendente → aplica agora. O dinheiro foi registrado e a
       *     aplicação falhou na primeira vez; reenvio existe exatamente para
       *     isso.
       */
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err

      const anterior = await withDb(() => prisma.paymentNotice.findUnique({
        where: { deliveryKey: chaveDaEntrega(aviso, evento) ?? '' },
        select: { id: true, appliedAt: true },
      }))
      if (!anterior || anterior.appliedAt || !dono) {
        return NextResponse.json({ ok: true, duplicado: true })
      }
      guardado = anterior
      /*
       * E O AVISO PASSA A TER DONO AGORA.
       *
       * Na primeira entrega a conta ainda não existia, então a linha foi
       * gravada com `studentId` nulo. O reenvio acha o aluno e aplica — mas
       * só escrevia `appliedAt`, e `pagamentosSemDono` filtra por
       * `studentId: null`: o aviso APLICADO ficava para sempre na lista de
       * "pagamentos sem dono" do painel, que é a lista que eu olho para
       * achar à mão quem pagou e não recebeu.
       */
      await withDb(() => prisma.paymentNotice.update({
        where: { id: anterior.id },
        data: { studentId: dono.id },
      }))
    }

    /*
     * SEM DONO não é erro: é alguém que comprou antes de criar a conta, ou que
     * pagou com outro e-mail. O aviso fica guardado esperando — e agora a
     * pessoa é AVISADA, que era o pedaço que faltava.
     *
     * Era o pior lugar do fluxo inteiro: dinheiro entrando e silêncio saindo.
     * O comprador ficava com o recibo da Kiwify, que não tem link do curso, e
     * com a tarefa de adivinhar que precisava criar uma conta com exatamente o
     * mesmo e-mail. Ninguém adivinha isso.
     *
     * UMA VEZ SÓ, pelo primeiro aviso daquele e-mail. Uma assinatura sem dono
     * renova todo mês, e repetir "falta criar a conta" a cada cobrança
     * ensinaria a pessoa a arquivar sem ler. Entrega repetida também não chega
     * aqui: ela sai acima, como duplicado.
     *
     * `await` sem try, como no outro envio: `enviar` não lança, por
     * construção, e um provedor fora do ar não pode virar 500 e fazer a Kiwify
     * reenviar o pedido por dez minutos.
     */
    if (!dono) {
      if (regra.estado === 'active') {
        const anteriores = await withDb(() => prisma.paymentNotice.count({
          where: { email, id: { not: guardado.id } },
        }))
        if (anteriores === 0) {
          const carta = faltaAConta({ convite: tokenDaCompra(email), plano })
          await enviar({ ...carta, para: email })
        }
      }
      return NextResponse.json({ ok: true, aplicado: false })
    }

    try {
      await withDb(() => prisma.student.update({
        where: { id: dono.id },
        data: dadosDoAluno,
      }))
      await withDb(() => prisma.paymentNotice.update({
        where: { id: guardado.id },
        data: { appliedAt: new Date() },
      }))

      /*
       * "Seu acesso está pronto", com o link do curso.
       *
       * SÓ QUANDO O ACESSO É NOVO. A Kiwify renova sozinha todo mês, e
       * mandar "está liberado" a cada renovação treinaria a pessoa a
       * arquivar sem ler — e aí o e-mail que importa, no dia em que
       * importar, também não seria lido. Quem já estava pagando recebe o
       * recibo da Kiwify e mais nada daqui.
       *
       * DEPOIS de gravar, e com await sem try: `enviar` não lança, por
       * construção. Se o provedor estiver fora do ar o e-mail não sai, e a
       * resposta continua 200 — o dinheiro já está registrado e aplicado, e
       * um 500 aqui só faria a Kiwify reenviar o pedido por dez minutos.
       */
      /*
       * `(dono.plan ?? 'free') === 'free'` lia a coluna errada: ela diz qual
       * plano a pessoa JÁ TEVE, não se ela tem acesso agora. Quem assinou
       * seis meses, deixou vencer e voltou a pagar continua com
       * `plan: 'monthly'` — e era exatamente essa pessoa, a que voltou, que
       * não recebia o e-mail com o link do curso. "Quem JÁ ESTAVA pagando
       * recebe o recibo da Kiwify e mais nada daqui" é a regra certa, e quem
       * a responde é `assinaturaValendo`.
       */
      if (regra.estado === 'active' && !assinaturaValendo(dono)) {
        const carta = acessoLiberado({
          nome: dono.name,
          studentId: dono.id,
          plano: plano,
          renovaEm: valeAte,
        })
        await enviar({ ...carta, para: email })
      }

      return NextResponse.json({ ok: true, aplicado: true })
    } catch {
      /**
       * FALHOU AO APLICAR. E a resposta certa depende de para que lado o
       * aviso ia — o que não era o caso antes, e era um buraco de dinheiro.
       *
       * REVOGAÇÃO (reembolso, chargeback, cancelamento) → 500, para a Kiwify
       * reenviar. Antes era 200 em todo caso, com o raciocínio de que o aviso
       * fica pendente e "já paguei e não liberou" aplica depois. Esse
       * raciocínio vale para quem GANHA acesso: a pessoa está esperando, e ela
       * mesma aperta o botão. Para quem PERDE, não vale nada — ninguém volta
       * ao site para pedir que o próprio acesso seja cortado. O aviso ficaria
       * pendente para sempre e o reembolsado estudaria de graça, com um 200
       * nosso dizendo que estava tudo certo.
       *
       * CONCESSÃO → 200, como antes: o dinheiro está registrado, a pessoa
       * recupera o acesso sozinha na Conta, e reenviar bateria no mesmo erro.
       */
      if (regra.estado !== 'active') {
        return NextResponse.json({ error: 'Não foi possível revogar' }, { status: 500 })
      }
      return NextResponse.json({ ok: true, aplicado: false, pendente: true })
    }
  } catch {
    // Aqui o aviso não foi gravado. 500 é certo: queremos o reenvio.
    return NextResponse.json({ error: 'Não foi possível gravar' }, { status: 500 })
  }
}
