import { notFound, redirect } from 'next/navigation'
import { accentTag } from '@/lib/accents'
import { prisma, withDb } from '@/lib/db'
import { Paywall } from '@/components/Paywall'
import { motivoDoBloqueio, podeAbrir, venceuEm } from '@/lib/plano'
import { trilhaPorId } from '@/lib/trilhas'
import { PlayerDaLicao } from './view'
import { precisaEntrarNaConta } from '@/lib/student-guard'

/** Uma lição de trilha, do começo ao fim. */
export default async function LicaoPage({
  params,
}: {
  params: Promise<{ studentId: string; trilha: string; modulo: string; licao: string }>
}) {
  const { studentId, trilha: trilhaId, modulo: moduloId, licao: indice } = await params

  // Mesma régua do portal: quem tem senha e está sem sessão entra antes de
  // ver a tela. Sem isto aqui, um link direto para esta página contornaria o
  // desvio do portal e a pessoa estudaria com cada gravação recusada em
  // silêncio. Ver lib/student-guard.ts.
  if (await precisaEntrarNaConta(studentId)) redirect('/entrar')

  const student = await withDb(() => prisma.student.findUnique({
    where: { id: studentId },
    select: {
      course: true, accent: true,
      plan: true, planStatus: true, renewsAt: true,
      testResult: { select: { course: true } },
    },
  }))
  if (!student) notFound()

  const curso = student.course ?? student.testResult?.course
  const trilha = trilhaPorId(trilhaId)
  const modulo = trilha?.modulos.find(m => m.id === moduloId)
  const posicao = Number(indice)
  const licao = modulo?.licoes[posicao]
  if (curso !== 'en' || !trilha || !modulo || !licao) notFound()

  // Do segundo módulo em diante é plano pago. O primeiro fica aberto para a
  // pessoa saber o que está comprando antes de comprar.
  const bloqueio = motivoDoBloqueio(student, { tipo: 'modulo-de-trilha', numero: modulo.numero })
  if (bloqueio) return <Paywall studentId={studentId} oQue={modulo.nome} motivo={bloqueio} venceuEm={venceuEm(student)} />

  // A simulação tem portão PRÓPRIO, e até agora ninguém o consultava.
  //
  // `{ tipo: 'simulacao' }` existe em lib/plano.ts desde o começo e nenhuma
  // tela perguntava por ele: as seis simulações escritas estão em módulos 2, 4
  // e 6, e o módulo já cobrava. Ou seja, elas eram pagas por acidente de
  // posição, não por regra — e no dia em que alguém escrevesse uma simulação
  // para o módulo 1, que é a amostra grátis, ela abriria de graça sem ninguém
  // perceber, porque a regra que diz que simulação é paga nunca rodava.
  //
  // Tirar o bloco é melhor que barrar a lição inteira: o módulo 1 é a amostra
  // de propósito, e a pessoa deve continuar vendo o resto da aula.
  const licaoServida = podeAbrir(student, { tipo: 'simulacao' })
    ? licao
    : { ...licao, blocos: licao.blocos.filter(b => b.tipo !== 'simulacao') }

  return (
    <PlayerDaLicao
      studentId={studentId}
      trilha={trilha}
      modulo={modulo}
      licao={licaoServida}
      posicao={posicao}
      ultima={posicao >= modulo.licoes.length - 1}
      lang={accentTag(curso, student.accent)}
    />
  )
}
