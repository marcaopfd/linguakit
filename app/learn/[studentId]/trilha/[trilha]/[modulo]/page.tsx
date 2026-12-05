import { notFound, redirect } from 'next/navigation'
import { accentTag } from '@/lib/accents'
import { prisma, withDb } from '@/lib/db'
import { Paywall } from '@/components/Paywall'
import { assinaturaValendo, motivoDoBloqueio, venceuEm } from '@/lib/plano'
import { resumoDaTrilha, resumoDoModulo, trilhaPorId } from '@/lib/trilhas'
import { EN_MODULES } from '@/lib/curriculum-en'
import { frasesDoMomento } from '@/lib/trilhas/kit'
import { toCourseIndex } from '@/lib/curriculum-index'
import { LicoesDoModulo } from './view'
import { precisaEntrarNaConta } from '@/lib/student-guard'

/** As lições de um módulo de trilha, uma lista curta antes de entrar. */
export default async function ModuloDaTrilhaPage({
  params,
}: {
  params: Promise<{ studentId: string; trilha: string; modulo: string }>
}) {
  const { studentId, trilha: trilhaId, modulo: moduloId } = await params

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
      lessons: { select: { moduleId: true, unitIndex: true } },
      testResult: { select: { course: true } },
    },
  }))
  if (!student) notFound()

  const curso = student.course ?? student.testResult?.course
  const trilha = trilhaPorId(trilhaId)
  const modulo = trilha?.modulos.find(m => m.id === moduloId)
  if (curso !== 'en' || !trilha || !modulo || !modulo.licoes.length) notFound()

  const bloqueio = motivoDoBloqueio(student, { tipo: 'modulo-de-trilha', numero: modulo.numero })
  if (bloqueio) return <Paywall studentId={studentId} oQue={modulo.nome} motivo={bloqueio} venceuEm={venceuEm(student)} />

  return (
    <LicoesDoModulo
      studentId={studentId}
      trilha={resumoDaTrilha(trilha, toCourseIndex(EN_MODULES))}
      modulo={resumoDoModulo(modulo)}
      feitas={student.lessons.filter(l => l.moduleId === modulo.id).map(l => l.unitIndex)}
      lang={accentTag(curso, student.accent)}
      // Contado aqui porque `frasesDoMomento` varre as lições do módulo, e
      // chamá-lo da tela traria o conteúdo pago para o pacote do navegador.
      frasesNoMomento={frasesDoMomento(trilha, modulo.id).length}
      assinante={assinaturaValendo(student)}
    />
  )
}
