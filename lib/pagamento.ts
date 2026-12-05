import { prisma, withDb } from './db'
import { assinaturaValendo } from './plano'
import { enviar } from './email'
import { acessoLiberado } from './emails/acesso-liberado'

/**
 * O encontro entre o dinheiro e a conta.
 *
 * A Kiwify avisa por e-mail de quem comprou — não por id de aluno, que ela
 * não conhece. Então existem três ordens possíveis, e as três precisam
 * terminar no mesmo lugar:
 *
 *   1. cria a conta, depois paga  → o webhook acha o aluno e grava nele;
 *   2. paga, depois cria a conta  → o aviso fica guardado e o cadastro o acha;
 *   3. paga com outro e-mail      → o aviso fica sem dono, visível no painel.
 *
 * O caso 2 era o furo: o aviso virava um 200 e sumia. Quem comprasse o plano
 * anual antes de se cadastrar esperaria a renovação — um ano — para ter
 * acesso ao que já tinha pago.
 */

export type DadosDoPlano = {
  plan: string
  planStatus: string
  renewsAt: Date | null
  billingRef?: string
}

/** O que guardamos de um aviso, na parte que interessa a esta decisão. */
export type AvisoGuardado = {
  plan: string
  status: string
  renewsAt: Date | null
  billingRef: string | null
  createdAt: Date
}

/**
 * Qual dos avisos guardados vale.
 *
 * O mais recente, sempre. Quem pagou em janeiro e cancelou em março tem dois
 * avisos esperando, e aplicar o de janeiro daria acesso a quem cancelou. A
 * ordem que a Kiwify mandou é a ordem dos fatos.
 */
export function avisoQueVale<T extends { createdAt: Date }>(avisos: T[]): T | null {
  if (!avisos.length) return null
  return avisos.reduce((a, b) => (b.createdAt.getTime() > a.createdAt.getTime() ? b : a))
}

/**
 * O aviso traduzido para as colunas do aluno.
 *
 * Só aviso ATIVO carrega data de validade. Um aviso de cancelamento guarda a
 * data em que a assinatura ia renovar, e aplicar essa data aqui devolveria
 * acesso a quem não deveria ter: em lib/plano.ts, data futura vale mais que
 * estado cancelado. O caminho normal (o webhook aplicando na hora) preserva o
 * período já pago mexendo só no estado; este caminho é o do conserto depois de
 * uma falha, e aí o seguro é não prorrogar nada.
 */
export function planoDoAviso(aviso: AvisoGuardado): DadosDoPlano {
  return {
    plan: aviso.plan,
    planStatus: aviso.status,
    renewsAt: aviso.status === 'active' ? aviso.renewsAt : null,
    // Só sobrescreve o billingRef quando o aviso traz um: `undefined` em
    // Prisma quer dizer "não mexe", e apagar uma referência que já existia
    // deixaria a renovação seguinte sem como achar o aluno.
    ...(aviso.billingRef ? { billingRef: aviso.billingRef } : {}),
  }
}

/**
 * Quais dos avisos guardados ESTA conta pode receber.
 *
 * A regra inteira em uma linha, e ela se lê como uma frase: o que já é seu,
 * mais o que não é de ninguém — e esse segundo só com prova.
 *
 *   - `studentId === meu`  → o webhook achou esta conta pelo e-mail da venda e
 *     aplicar falhou depois. É o conserto de uma falha nossa, e é para isso que
 *     "já paguei e não liberou" existe. Entra sempre;
 *   - `studentId === null` → ninguém foi achado: comprou antes de ter conta, ou
 *     pagou com outro e-mail. Entra só com prova;
 *   - `studentId` de outro → nunca. Aquele aviso está pendente PARA OUTRA
 *     conta, e nem a prova do e-mail muda isso: quem teve esse e-mail antes
 *     chegou primeiro, e o dinheiro é da assinatura dele.
 *
 * Função pura e exportada de propósito: é a decisão que o furo exigia, e
 * decisão que não pode ser medida sem banco não é medida nunca.
 */
export function avisosQuePodemEntrar<T extends { studentId: string | null }>(
  avisos: T[],
  studentId: string,
  provado: boolean,
): T[] {
  return avisos.filter(a => a.studentId === studentId || (provado && a.studentId === null))
}

/**
 * Se o aviso aplicado DEU acesso.
 *
 * Achar um aviso guardado e liberar o plano são duas coisas, e as duas telas
 * que chamam `aplicarPagamentoPendente` tratavam como uma: `if (pago)`. O
 * aviso que estava esperando pode ser um cancelamento ou um reembolso — quem
 * pagou com outro e-mail, nunca criou a conta e depois pediu o dinheiro de
 * volta deixa os dois guardados, e vale o mais recente (`avisoQueVale`).
 * Aplicá-lo é certo; dizer "Pronto, está tudo seu" e abrir um botão que leva
 * a um curso trancado é que não é.
 *
 * Mora aqui, e não em cada tela, porque são duas — /obrigado e a rota de
 * "já paguei e não liberou" — e uma das duas ia ficar diferente.
 */
export function liberouAcesso(aplicado: DadosDoPlano | null, agora: Date = new Date()): boolean {
  return Boolean(aplicado && assinaturaValendo(aplicado, agora))
}

/**
 * Aplica a um aluno o pagamento que já estava esperando pelo e-mail dele.
 *
 * Chamado no cadastro e em "já paguei e não liberou". Quando há mais de um
 * aviso para o mesmo e-mail, vale o mais recente: o último evento é a verdade
 * de agora (quem pagou e depois cancelou está cancelado, não ativo).
 *
 * Devolve o que foi aplicado, ou null quando não havia nada esperando.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * O AVISO SEM DONO É DE QUEM TEM A PROVA, E NÃO DE QUEM DIGITOU O E-MAIL.
 *
 * O furo medido, no produto rodando, em três lugares: semeei um aviso anual
 * ativo para `vitima@…` sem dono, criei uma conta com esse e-mail e sem token
 * nenhum, e o cadastro devolveu `"plano":"annual"`. O mesmo aviso caiu numa
 * segunda conta pelo botão "já paguei e não liberou" (`encontrado: true`), e
 * numa terceira só por abrir /obrigado, sem clicar em nada — a tela dizia
 * "Pronto. Está tudo seu." Quem souber o e-mail de um comprador que ainda não
 * tem conta leva o plano dele, de três maneiras.
 *
 * `provado` é a resposta, e a prova é UMA: o token assinado que saiu no e-mail
 * "recebi o seu pagamento, falta criar a conta" (lib/compra.ts), mandado para
 * a caixa do comprador no instante da compra — antes de qualquer um saber que
 * houve compra. Quem o apresenta esteve naquela caixa.
 *
 * Sem prova, só entram os avisos que JÁ TÊM DONO, e dono é coisa que o webhook
 * escreve quando ele mesmo achou a conta pelo e-mail da venda. Esse é o
 * conserto de uma falha nossa — o aviso foi gravado, aplicar falhou — e é o
 * que "já paguei e não liberou" existe para resolver. Aviso sem dono fica
 * pendente, fica na lista de "pagamentos sem dono" do painel, e espera a prova
 * ou a minha mão. É um pagamento que não encontra conta; nunca foi para ser
 * entregue a quem apareceu primeiro.
 */
export async function aplicarPagamentoPendente(
  email: string,
  studentId: string,
  opcoes: { provado?: boolean } = {},
): Promise<DadosDoPlano | null> {
  const avisos = await withDb(() => prisma.paymentNotice.findMany({
    where: { email, appliedAt: null },
    orderBy: { createdAt: 'desc' },
  }))

  const permitidos = avisosQuePodemEntrar(avisos, studentId, opcoes.provado === true)

  const atual = avisoQueVale(permitidos)
  if (!atual) return null
  const dados = planoDoAviso(atual)

  await withDb(() => prisma.student.update({ where: { id: studentId }, data: dados }))

  // Todos os avisos daquele e-mail passam a ter dono, não só o que venceu:
  // os anteriores são história desta mesma assinatura, e deixá-los pendentes
  // faria o próximo cadastro com o mesmo e-mail aplicar um estado antigo.
  //
  // POR ID, e não mais `where: { email, appliedAt: null }`: sem prova, os
  // avisos sem dono não foram considerados, e marcá-los aplicados os enterraria
  // — sairiam de `pagamentosSemDono`, que é a lista do painel, e o pagamento
  // que ninguém recebeu deixaria de aparecer para mim.
  await withDb(() => prisma.paymentNotice.updateMany({
    where: { id: { in: permitidos.map(a => a.id) } },
    data: { studentId, appliedAt: new Date() },
  }))

  /*
   * O mesmo "seu acesso está pronto" que o webhook manda.
   *
   * Este é o OUTRO caminho de liberação, e esquecê-lo deixaria sem e-mail
   * exatamente quem mais precisa dele: quem comprou antes de ter conta, ou
   * com um e-mail diferente, e teve de apertar "já paguei e não liberou". É
   * a pessoa que já passou por um susto — mandar o link do curso para ela
   * vale mais do que para quem entrou pelo caminho feliz.
   *
   * Só quando o plano FICOU ativo: um aviso antigo de cancelamento também
   * passa por aqui, e "está liberado" seria mentira.
   */
  if (dados.plan && dados.plan !== 'free' && dados.planStatus === 'active') {
    const aluno = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { name: true },
    }))
    const carta = acessoLiberado({
      nome: aluno?.name ?? '',
      studentId,
      plano: dados.plan,
      renovaEm: dados.renewsAt ?? null,
    })
    await enviar({ ...carta, para: email })
  }

  return dados
}

/**
 * Há um pagamento guardado para este e-mail que ESTA conta não pode receber?
 *
 * É a diferença entre "não achei nada" e "achei, e não é seu até você provar".
 * Sem isto, "já paguei e não liberou" diria "nenhum pagamento à espera para
 * ana@exemplo.com" a quem tem exatamente um pagamento à espera — a mesma
 * mentira que o commit fd6f460 consertou do outro lado, agora pelo avesso.
 *
 * Quem chama responde com o caminho que existe: o link do e-mail da compra,
 * que leva o token. E ele continua valendo por trinta dias (lib/compra.ts).
 */
/**
 * O que é "sem dono", como um VALOR e não como texto solto na consulta.
 *
 * Mora aqui porque a pergunta não pode ser medida de outro jeito: a função
 * abaixo é um `count` no banco, e teste nenhum que rode sem banco alcança o
 * `where`. Troquei `studentId: null` por `studentId: { not: null }` à mão para
 * conferir, e a suíte inteira passou verde — a tela diria "achei, e não é seu"
 * exatamente a quem o aviso JÁ pertence, e ninguém reclamaria.
 *
 * Como constante, a consulta e o teste não podem divergir: é o mesmo objeto.
 */
export const SEM_DONO = { appliedAt: null, studentId: null } as const

export async function avisoSemDonoEsperando(email: string): Promise<boolean> {
  const quantos = await withDb(() => prisma.paymentNotice.count({
    where: { email, ...SEM_DONO },
  }))
  return quantos > 0
}

/** Os avisos que chegaram e não acharam ninguém. O painel mostra esta lista. */
export async function pagamentosSemDono() {
  return withDb(() => prisma.paymentNotice.findMany({
    where: { studentId: null },
    orderBy: { createdAt: 'desc' },
    take: 100,
  }))
}
