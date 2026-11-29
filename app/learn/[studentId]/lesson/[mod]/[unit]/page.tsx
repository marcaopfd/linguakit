import { notFound, redirect } from 'next/navigation'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { findLesson } from '@/lib/curriculum-index'
import { LessonPageView } from '@/components/LessonPageView'
import { accentTag } from '@/lib/accents'
import { prisma, withDb } from '@/lib/db'
import { precisaEntrarNaConta } from '@/lib/student-guard'

/**
 * The student's course used to be resolved by a fetch from the browser, which
 * meant both curricula had to be in the client bundle. Reading it here keeps
 * them server-side and sends down a single unit.
 */
export default async function LearnLessonPage({
  params,
}: {
  params: Promise<{ studentId: string; mod: string; unit: string }>
}) {
  const { studentId, mod: modId, unit: unitParam } = await params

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
  const lesson = findLesson(isEN ? EN_MODULES : MODULES, modId, Number(unitParam))
  if (!lesson) notFound()

  return (
    <LessonPageView
      unit={lesson.unit}
      mod={lesson.mod}
      unitIndex={Number(unitParam)}
      moduleBase={`/learn/${studentId}/module`}
      pdfBase={isEN ? '/api/pdf/en' : '/api/pdf/pt'}
      progressKey={isEN ? 'lk_progress_en' : 'lk_progress'}
      studentId={studentId}
      lang={accentTag(student.course ?? student.testResult?.course, student.accent)}
    />
  )
}
