import { precisaSerProfessor } from '@/lib/auth'
import { prisma, withDb } from '@/lib/db'
import { FILA_SEM_RESPOSTA, HISTORICO_RESPONDIDAS } from '@/lib/duvidas'
import { ResponderDuvidas } from './view'

/**
 * Onde o professor responde.
 *
 * Esta página é a que decide o que aparece numa página pública do site, então
 * ela mostra as não respondidas primeiro: a fila é o trabalho, e o que já foi
 * respondido é histórico.
 *
 * E isso agora é verdade. Era uma consulta só, ordenada por `answeredAt: 'asc'`
 * — que em Postgres joga NULL para o FIM, ou seja, joga para o fim exatamente
 * a dúvida que ninguém respondeu. São duas consultas, e o porquê de cada ordem
 * está em lib/duvidas.ts, ao lado da medição.
 */
export const dynamic = 'force-dynamic'

export default async function PainelDuvidasPage() {
  // O proxy já barra, mas a doc do Next diz que ele é checagem otimista.
  // Ver lib/auth.ts.
  await precisaSerProfessor('/painel/duvidas')

  const campos = {
    id: true, text: true, context: true, publishedText: true,
    answer: true, published: true, createdAt: true, answeredAt: true,
    student: { select: { name: true, email: true } },
  } as const

  // A fila primeiro, o histórico depois: a tela separa as duas seções pela
  // ordem em que recebe, e nenhuma resposta antiga entra na frente do trabalho.
  const [fila, historico] = await Promise.all([
    withDb(() => prisma.question.findMany({ ...FILA_SEM_RESPOSTA, select: campos })),
    withDb(() => prisma.question.findMany({ ...HISTORICO_RESPONDIDAS, select: campos })),
  ])
  const duvidas = [...fila, ...historico]

  return (
    <ResponderDuvidas
      duvidas={duvidas.map(d => ({
        id: d.id,
        texto: d.text,
        contexto: d.context,
        perguntaRevisada: d.publishedText,
        resposta: d.answer,
        publicada: d.published,
        criadaEm: d.createdAt.toISOString(),
        respondidaEm: d.answeredAt ? d.answeredAt.toISOString() : null,
        aluno: d.student.name,
        email: d.student.email,
      }))}
    />
  )
}
