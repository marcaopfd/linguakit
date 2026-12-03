import { precisaSerProfessor } from '@/lib/auth'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { toCourseIndex } from '@/lib/curriculum-index'
import { StudentDetailView } from './view'

export default async function Page() {
  // O proxy já barra, mas a doc do Next diz que ele é checagem otimista.
  // Ver lib/auth.ts.
  await precisaSerProfessor('/students')

  return <StudentDetailView ptModules={toCourseIndex(MODULES)} enModules={toCourseIndex(EN_MODULES)} />
}
