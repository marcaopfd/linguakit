import { notFound, redirect } from 'next/navigation'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { toModuleSummary } from '@/lib/curriculum-index'
import { ModulePageView } from '@/components/ModulePageView'
import { accentTag } from '@/lib/accents'
import { prisma, withDb } from '@/lib/db'
import { precisaEntrarNaConta } from '@/lib/student-guard'

export default async function LearnModulePage({
  params,
}: {
  params: Promise<{ studentId: string; id: string }>
}) {
  const { studentId, id } = await params

  // Mesma régua do portal: quem tem senha e está sem sessão entra antes de
  // ver a tela. Sem isto aqui, um link direto para esta página contornaria o
  // desvio do portal e a pessoa estudaria com cada gravação recusada em
  // silêncio. Ver lib/student-guard.ts.
  if (await precisaEntrarNaConta(studentId)) redirect('/entrar')

  const student = await withDb(() => prisma.student.findUnique({
    where: { id: studentId },
    select: { course: true, accent: true, testResult: { select: { course: true } } },
  }))
  if (!student) notFound()

  const isEN = (student.course ?? student.testResult?.course) === 'en'
  const mod = (isEN ? EN_MODULES : MODULES).find(m => m.id === id)
  if (!mod) notFound()

  return (
    <ModulePageView
      mod={toModuleSummary(mod)}
      lessonBase={`/learn/${studentId}/lesson`}
      backHref={`/learn/${studentId}`}
      progressKey={isEN ? 'lk_progress_en' : 'lk_progress'}
      studentId={studentId}
      practiceBase={`/learn/${studentId}/praticar`}
      liveBase={`/learn/${studentId}/conversa`}
      lang={accentTag(student.course ?? student.testResult?.course, student.accent)}
    />
  )
}
