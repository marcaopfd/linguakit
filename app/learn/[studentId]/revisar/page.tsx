import { notFound, redirect } from 'next/navigation'
import { accentTag } from '@/lib/accents'
import { prisma, withDb } from '@/lib/db'
import { ReviewView } from './view'
import { precisaEntrarNaConta } from '@/lib/student-guard'

export default async function ReviewPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params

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

  const items = await withDb(() => prisma.reviewItem.findMany({
    where: { studentId, dueAt: { lte: new Date() } },
    select: { id: true, exerciseType: true, question: true, expected: true, box: true },
    orderBy: { dueAt: 'asc' },
    take: 20,
  }))

  return <ReviewView studentId={studentId} items={items} lang={accentTag(student.course ?? student.testResult?.course, student.accent)} comNav={isEN} />
}
