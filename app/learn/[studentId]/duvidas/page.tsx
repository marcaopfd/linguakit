import { notFound, redirect } from 'next/navigation'
import { prisma, withDb } from '@/lib/db'
import { MinhasDuvidas } from './view'
import { precisaEntrarNaConta } from '@/lib/student-guard'

/**
 * As dúvidas do aluno: onde ele manda e onde ele lê a resposta.
 *
 * O aluno vê as dele, respondidas ou não. A publicação na página aberta é
 * decisão do professor, e a tela diz isso em vez de deixar a pessoa
 * descobrir que a dúvida dela virou página.
 */
export default async function DuvidasDoAlunoPage({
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

  const aluno = await withDb(() => prisma.student.findUnique({
    where: { id: studentId },
    select: { name: true },
  }))
  if (!aluno) notFound()

  const duvidas = await withDb(() => prisma.question.findMany({
    where: { studentId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, text: true, answer: true, published: true, createdAt: true, answeredAt: true },
  }))

  return (
    <MinhasDuvidas
      studentId={studentId}
      nome={aluno.name}
      iniciais={duvidas.map(d => ({
        id: d.id,
        texto: d.text,
        resposta: d.answer,
        publicada: d.published,
        criadaEm: d.createdAt.toISOString(),
        respondidaEm: d.answeredAt ? d.answeredAt.toISOString() : null,
      }))}
    />
  )
}
