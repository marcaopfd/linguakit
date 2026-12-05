import { notFound, redirect } from 'next/navigation'
import { EN_MODULES } from '@/lib/curriculum-en'
import { toCourseIndex } from '@/lib/curriculum-index'
import { prisma, withDb } from '@/lib/db'
import { assinaturaValendo } from '@/lib/plano'
import { resumoDaTrilha, trilhaPorId } from '@/lib/trilhas'
import { tamanhoDoKit } from '@/lib/trilhas/kit'
import { tarefasDaChegada } from '@/lib/trilhas/chegada'
import { MapaDaTrilha } from './view'
import { precisaEntrarNaConta } from '@/lib/student-guard'

/**
 * O mapa de uma trilha: os módulos como um caminho de cima para baixo.
 *
 * Só existe no curso de inglês. Quem estuda português cai no 404, que é a
 * verdade — a trilha não existe para ele.
 */
export default async function TrilhaPage({
  params,
}: {
  params: Promise<{ studentId: string; trilha: string }>
}) {
  const { studentId, trilha: trilhaId } = await params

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
      lessons: { select: { moduleId: true, unitIndex: true } },
      testResult: { select: { course: true } },
    },
  }))
  if (!student) notFound()

  const isEN = (student.course ?? student.testResult?.course) === 'en'
  const trilha = trilhaPorId(trilhaId)
  if (!isEN || !trilha || !trilha.disponivel) notFound()

  const niveis = toCourseIndex(EN_MODULES)

  return (
    <MapaDaTrilha
      studentId={studentId}
      trilha={resumoDaTrilha(trilha, niveis)}
      niveis={niveis}
      frasesNoKit={tamanhoDoKit(trilha)}
      // Contado aqui, e não na tela, porque a lista de tarefas é material do
      // plano: importá-la do componente cliente a empacotaria para o
      // navegador de todo aluno, pagante ou não.
      tarefasNaChegada={tarefasDaChegada(trilha.id)}
      lessons={student.lessons}
      assinante={assinaturaValendo(student)}
    />
  )
}
