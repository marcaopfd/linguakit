import { notFound, redirect } from 'next/navigation'
import { prisma, withDb } from '@/lib/db'
import { assinaturaValendo } from '@/lib/plano'
import { resumoDasMusicas } from '@/lib/musicas'
import { ListaDeMusicas } from './view'
import { precisaEntrarNaConta } from '@/lib/student-guard'

/**
 * A estante de músicas.
 *
 * Existe só no curso de inglês: são quarenta músicas em inglês, escolhidas
 * para quem fala português. O dia em que o curso de português tiver as suas,
 * esta tela ganha uma irmã — e não um `if` dentro dela.
 */
export default async function MusicasPage({
  params,
}: {
  params: Promise<{ studentId: string }>
}) {
  const { studentId } = await params

  // Mesma régua do portal: quem tem senha e está sem sessão entra antes de
  // ver a tela. Sem isto aqui, um link direto para esta página contornaria o
  // desvio do portal e a pessoa estudaria com cada gravação recusada em
  // silêncio. Ver lib/student-guard.ts.
  if (await precisaEntrarNaConta(studentId)) redirect('/entrar')

  const student = await withDb(() => prisma.student.findUnique({
    where: { id: studentId },
    select: {
      course: true,
      plan: true, planStatus: true, renewsAt: true,
      testResult: { select: { course: true } },
    },
  }))
  if (!student) notFound()

  const curso = student.course ?? student.testResult?.course
  if (curso !== 'en') notFound()

  return (
    <ListaDeMusicas
      studentId={studentId}
      assinante={assinaturaValendo(student)}
      musicas={resumoDasMusicas()}
    />
  )
}
