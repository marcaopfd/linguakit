import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { prisma, withDb } from '@/lib/db'
import { aplicarPagamentoPendente, liberouAcesso } from '@/lib/pagamento'
import { assinaturaValendo } from '@/lib/plano'
import { sessaoDoToken, STUDENT_COOKIE } from '@/lib/student-auth'
import { DeVolta } from './view'

/**
 * Esta página herdava o título padrão do layout raiz, que até 30/11/2026
 * dizia "LinguaKit — Brazilian Portuguese" em inglês. É a primeira tela que
 * alguém vê DEPOIS DE PAGAR, e a aba do navegador dizia o nome errado do
 * produto no momento mais sensível que existe.
 *
 * `noindex` porque ela não é para ser encontrada no Google: só faz sentido
 * para quem acabou de voltar do checkout. Em robots.ts só /learn, /painel,
 * /students, /login e /api estão fora do índice — esta faltava.
 */
export const metadata: Metadata = {
  title: 'Compra recebida — LinguaKit',
  description: 'O seu plano está sendo liberado.',
  robots: { index: false, follow: false },
}

/**
 * A volta da Kiwify.
 *
 * O checkout acontece fora — o navegador bloqueia embutir a página da Kiwify,
 * e a API pública dela não cria pedido —, então o mais perto de "comprar
 * dentro do site" é a saída e a volta serem curtas. Esta é a volta: a Kiwify
 * manda o comprador para cá pela página de obrigado, e daqui ele cai dentro
 * do curso, com o plano já valendo.
 *
 * A Kiwify não manda parâmetro nenhum nessa URL, então quem a pessoa é só
 * pode vir do cookie de sessão deste navegador — que é justamente o navegador
 * de onde ela saiu para pagar. Sem sessão, a tela não adivinha: pede para
 * entrar.
 *
 * O aviso do pagamento costuma chegar em segundos, mas pode chegar depois
 * desta página abrir. Por isso ela tenta casar o pagamento guardado na hora,
 * e quando ainda não há nada, oferece conferir de novo em vez de dizer que
 * não deu certo.
 */
export default async function ObrigadoPage() {
  const sessao = sessaoDoToken((await cookies()).get(STUDENT_COOKIE)?.value)

  if (!sessao) return <DeVolta estado="sem-sessao" />

  const student = await withDb(() => prisma.student.findUnique({
    where: { id: sessao.studentId },
    select: {
      id: true, email: true, plan: true, planStatus: true, renewsAt: true,
      sessionVersion: true,
    },
  }))
  // Cookie de geração vencida é cookie derrubado por uma troca de senha, e
  // esta tela libera acesso pago: trata como quem não tem sessão.
  if (!student || sessao.geracao < student.sessionVersion) {
    return <DeVolta estado="sem-sessao" />
  }

  // Já valendo: o webhook chegou antes da pessoa. É o caso comum.
  if (assinaturaValendo(student)) {
    return <DeVolta estado="liberado" studentId={student.id} />
  }

  /*
   * Ainda não: pode haver um aviso guardado esperando este e-mail.
   *
   * SEM `provado`, de propósito, e esta tela era a pior das três: ela aplicava
   * o aviso só por carregar, sem um clique. Medido no produto — conta criada
   * com o e-mail de um comprador, aviso sem dono semeado, e esta página abriu
   * dizendo "Pronto. Está tudo seu." com o botão de começar.
   *
   * Sem prova só entra aviso que já tem dono, que é o conserto de uma falha
   * nossa (o webhook achou a conta e aplicar falhou). O caso legítimo que
   * passa por aqui é exatamente esse, porque quem chega nesta tela saiu DESTE
   * navegador para pagar, com a conta já existindo — então o webhook a achou.
   * Ver lib/pagamento.ts.
   */
  if (student.email) {
    try {
      const pago = await aplicarPagamentoPendente(student.email, student.id)
      /*
       * ACHAR UM AVISO NÃO É TER ACESSO. O aviso que estava esperando pode
       * ser um cancelamento ou um reembolso — quem pagou com outro e-mail,
       * nunca criou a conta e pediu o dinheiro de volta deixa os dois
       * guardados, e vale o mais recente. Esta tela dizia "Pronto. Está tudo
       * seu." e punha o botão de começar, que abria um curso trancado.
       */
      if (liberouAcesso(pago)) {
        return <DeVolta estado="liberado" studentId={student.id} />
      }
    } catch { /* a tela oferece tentar de novo */ }
  }

  return <DeVolta estado="esperando" studentId={student.id} />
}
