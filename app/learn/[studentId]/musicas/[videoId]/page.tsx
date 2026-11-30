import { notFound, redirect } from 'next/navigation'
import { Paywall } from '@/components/Paywall'
import { prisma, withDb } from '@/lib/db'
import { musica, musicaLivre } from '@/lib/musicas'
import { motivoDoBloqueio, venceuEm } from '@/lib/plano'
import { AulaDeMusica } from './view'
import { precisaEntrarNaConta } from '@/lib/student-guard'

/** Uma música: o trecho, o vocabulário do tema, duas perguntas e a escrita. */
export default async function MusicaPage({
  params,
}: {
  params: Promise<{ studentId: string; videoId: string }>
}) {
  const { studentId, videoId } = await params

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
  const m = musica(videoId)
  if (curso !== 'en' || !m) notFound()

  const bloqueio = motivoDoBloqueio(student, { tipo: 'musica', livre: musicaLivre(m) })
  if (bloqueio) {
    return <Paywall studentId={studentId} oQue={`${m.artista} — ${m.nome}`} motivo={bloqueio} venceuEm={venceuEm(student)} />
  }

  return <AulaDeMusica studentId={studentId} musica={m} />
}
