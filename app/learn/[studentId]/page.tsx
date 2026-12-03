import { notFound, redirect } from 'next/navigation'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { toCourseIndex } from '@/lib/curriculum-index'
import { prisma, withDb } from '@/lib/db'
import { numerosDoProduto } from '@/lib/numeros'
import { precisaEntrarNaConta } from '@/lib/student-guard'
import { resumoDasTrilhas } from '@/lib/trilhas'
import { LearnView } from './view'

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params

  // The portal used to answer 200 for a learner who does not exist: the page
  // rendered fine and the client fetch then said "not found" inside a perfectly
  // successful response. Crawlers and link checkers read that as a real page.
  //
  // A failed *lookup* is not the same as a missing learner, though, and the
  // difference matters to someone whose link is their only way in. If the
  // database cannot be reached the page still renders, and the view says so in
  // its own words rather than claiming the learner is gone.
  try {
    const student = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true },
    }))
    if (!student) notFound()
  } catch (err) {
    // notFound() works by throwing, so it must not be swallowed here.
    if (err && typeof err === 'object' && 'digest' in err) throw err
  }

  // Quem tem senha e está sem sessão vai para /entrar antes de ver a tela.
  //
  // As rotas do portal passaram a exigir isto, e sem este desvio o buraco
  // mudaria de lugar em vez de fechar: a pessoa abriria o próprio link num
  // aparelho novo, a tela carregaria pela metade e cada gravação seria
  // recusada em silêncio. Quem não tem senha não é desviado — para essa
  // pessoa o link é a única credencial que existe.
  if (await precisaEntrarNaConta(studentId)) redirect('/entrar')

  // Contado aqui, e nao no navegador: numerosDoProduto() le as musicas e as
  // trilhas inteiras, e importar isso de um componente de cliente mandaria os
  // arquivos grandes junto — o mesmo motivo de toCourseIndex existir.
  const numeros = numerosDoProduto()

  // A vitrine das trilhas, montada aqui pelo mesmo motivo: `TRILHAS` traz as
  // dezoito pastas de conteúdo pago, e a home é um componente de cliente.
  // Ver lib/trilhas/resumo.ts.
  const enIndice = toCourseIndex(EN_MODULES)

  return (
    <LearnView
      ptModules={toCourseIndex(MODULES)}
      enModules={enIndice}
      musicas={numeros.musicas}
      trilhas={resumoDasTrilhas(enIndice)}
      numeros={numeros}
    />
  )
}
