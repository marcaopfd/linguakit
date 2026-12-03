import { precisaSerProfessor } from '@/lib/auth'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { toCourseIndex } from '@/lib/curriculum-index'
import { DashboardView } from './view'

export default async function DashboardPage() {
  // O proxy já barra, mas a doc do Next diz que ele é checagem otimista.
  // Ver lib/auth.ts.
  await precisaSerProfessor('/painel')

  return <DashboardView ptModules={toCourseIndex(MODULES)} enModules={toCourseIndex(EN_MODULES)} />
}
