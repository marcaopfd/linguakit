import { notFound, redirect } from 'next/navigation'
import { accentTag, courseLang } from '@/lib/accents'
import { bandOfTheDay, dayKey } from '@/lib/daily-word'
import { prisma, withDb } from '@/lib/db'
import { revealAnswerAction, scoreGuessAction } from './actions'
import { DailyWordView } from './view'
import { precisaEntrarNaConta } from '@/lib/student-guard'

/** Never cached: the word turns over at midnight and the page must turn with it. */
export const dynamic = 'force-dynamic'

export default async function DailyWordPage({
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
    select: { course: true, accent: true, testResult: { select: { course: true } } },
  }))
  if (!student) notFound()

  const course = student.course ?? student.testResult?.course

  /*
   * A PALAVRA DO DIA É NO IDIOMA DO CURSO.
   *
   * Antes era portuguesa para todo mundo, com um argumento que soava bem: uma
   * palavra por dia para o site inteiro deixa o brasileiro e o americano
   * presos nas mesmas cinco letras, e é disso que as pessoas conversam.
   *
   * Só que a conta não fechava para quem paga. Quem estuda inglês abria a
   * Palavra do Dia e jogava em português — gastava cinco minutos por dia na
   * língua que já fala. A lista inglesa estava escrita, pronta, e nunca
   * aparecia para ninguém: quatrocentas e quarenta e cinco palavras de
   * código morto.
   *
   * O curso do aluno decide tudo, e de uma vez, para que nada saia de passo:
   * a lista da palavra, a voz que a lê e o idioma do significado.
   *
   * A interface continua na língua do aluno: `lang` é a língua ENSINADA, e
   * `uiStrings` inverte para chegar na que o aluno lê. `speakLang` é a língua
   * em que a palavra está escrita — as duas agora dão no mesmo tag, e dão de
   * propósito, porque é exatamente isso que "a palavra segue o curso"
   * significa. Os dois nomes continuam porque querem dizer coisas diferentes:
   * se um dia a palavra voltar a não seguir o curso, é aqui que elas se
   * separam de novo.
   */
  const tag = accentTag(course, student.accent)

  return (
    <DailyWordView
      studentId={studentId}
      dayKey={dayKey()}
      band={bandOfTheDay()}
      course={courseLang(course)}
      scoreAction={scoreGuessAction}
      revealAction={revealAnswerAction}
      lang={tag}
      speakLang={tag}
      comNav={course === 'en'}
    />
  )
}
