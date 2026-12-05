import { notFound, redirect } from 'next/navigation'
import { accentTag } from '@/lib/accents'
import { prisma, withDb } from '@/lib/db'
import { Paywall } from '@/components/Paywall'
import { motivoDoBloqueio, podeAbrir, venceuEm } from '@/lib/plano'
import { resumoDaTrilha, resumoDoModulo, trilhaPorId } from '@/lib/trilhas'
import { simulacaoPorId, type Simulacao } from '@/lib/trilhas/simulacoes'
import { EN_MODULES } from '@/lib/curriculum-en'
import { toCourseIndex } from '@/lib/curriculum-index'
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
  //
  // A conferência é POR BLOCO, e não uma só para a lição: uma das conversas é
  // a degustação (`livre`), e perguntar uma vez para a lição inteira daria a
  // resposta errada no dia em que uma lição tivesse as duas.
  const licaoServida = {
    ...licao,
    blocos: licao.blocos.filter(b => {
      if (b.tipo !== 'simulacao') return true
      const sim = simulacaoPorId(b.simulacaoId)
      return !!sim && podeAbrir(student, { tipo: 'simulacao', livre: sim.livre ?? false })
    }),
  }

  // As simulações DESTA lição, resolvidas aqui.
  //
  // O `simulador.tsx` é componente de cliente e importava `simulacaoPorId`
  // direto — o que empacotava as seis conversas pagas, com gabarito, no
  // JavaScript servido a qualquer visitante. Agora atravessa só o que esta
  // lição usa, e só depois do `podeAbrir` logo acima: se o bloco foi
  // retirado, nem o dicionário chega.
  const simulacoes: Record<string, Simulacao> = {}
  for (const bloco of licaoServida.blocos) {
    if (bloco.tipo !== 'simulacao') continue
    const sim = simulacaoPorId(bloco.simulacaoId)
    if (sim) simulacoes[bloco.simulacaoId] = sim
  }

  return (
    <PlayerDaLicao
      studentId={studentId}
      trilha={resumoDaTrilha(trilha, toCourseIndex(EN_MODULES))}
      modulo={resumoDoModulo(modulo)}
      licao={licaoServida}
      simulacoes={simulacoes}
      posicao={posicao}
      ultima={posicao >= modulo.licoes.length - 1}
      lang={accentTag(curso, student.accent)}
    />
  )
}
