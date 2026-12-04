import { precisaSerProfessor } from '@/lib/auth'

/**
 * O portão de /students, que faltava.
 *
 * `app/students/page.tsx` é `'use client'` — a lista é toda interativa — e um
 * componente de cliente não pode `await` nada: ele era a única das quatro
 * telas do professor sem conferência de servidor. /painel, /painel/duvidas e
 * /students/[id] chamam `precisaSerProfessor` cada uma na sua página, e as
 * três têm o mesmo comentário escrito ao lado: o proxy já barra, mas a doc do
 * Next diz que ele é checagem OTIMISTA, e a recomendação dela é conferir onde
 * o dado é lido.
 *
 * Um layout é onde isso cabe, porque um layout de servidor pode envolver uma
 * página de cliente. E envolve /students/[id] de carona, que já conferia por
 * si — duas voltas no mesmo parafuso não apertam demais.
 *
 * O que estava do outro lado desta porta: nome, e-mail, plano, data de
 * renovação, resultado do teste e o histórico de aulas de TODOS os alunos, e
 * a lista de pagamentos sem dono.
 */
export default async function StudentsLayout({ children }: { children: React.ReactNode }) {
  await precisaSerProfessor('/students')
  return children
}
