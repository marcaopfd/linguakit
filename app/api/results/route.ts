import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { callerKey, noteAccountCreated, tooManyAccounts } from '@/lib/rate-limit'
import { requireTeacher } from '@/lib/auth'
import { normalizar } from '@/lib/origem'
import { lerFiltro, ondeDoFiltro, pularAte, seloDoPlano } from '@/lib/painel'
import {
  NOME_DO_NIVEL, SECTIONS_EN, SECTIONS_PT, calculateResult, errosParaRevisar, lerRespostas,
} from '@/lib/placement-test'
import { firstSchedule } from '@/lib/review'

/**
 * A lista do painel: uma PÁGINA dela, com busca e filtro.
 *
 * Era a tabela inteira, sem `take`, com o resultado do teste e duas
 * subconsultas por aluno — e a tela refaz este pedido a cada 30 segundos. Uma
 * consulta que não tem teto é uma consulta que fica mais lenta todo mês; a que
 * decide quem entra está em lib/painel.ts, medida contra `assinaturaValendo`.
 *
 * `total` vai junto com a página porque o cabeçalho diz quantos alunos existem,
 * e `students.length` passou a ser quantos CABEM numa página.
 */
export async function GET(req: NextRequest) {
  const denied = await requireTeacher(req)
  if (denied) return denied

  try {
    /**
     * A lista da newsletter, inteira, só com os e-mails.
     *
     * Precisa ser um pedido à parte porque o botão "Copiar e-mails" copia a
     * LISTA, e a tela agora recebe uma página de 50. Sem isto, o botão passaria
     * a copiar os inscritos dos 50 primeiros alunos e ninguém notaria — o
     * resultado continua sendo uma fileira de e-mails plausível.
     *
     * Barata por não carregar mais nada: uma coluna, sem o teste de nível nem
     * as duas subconsultas de atividade.
     */
    if (req.nextUrl.searchParams.get('emails') === 'newsletter') {
      const inscritos = await withDb(() => prisma.student.findMany({
        where: { newsletter: true, email: { not: null } },
        select: { email: true },
        orderBy: { createdAt: 'desc' },
      }))
      return NextResponse.json({ emails: inscritos.map(i => i.email).filter(Boolean) })
    }

    const filtro = lerFiltro(req.nextUrl.searchParams)
    const where = ondeDoFiltro(filtro)

    // Explicit select: the password hash must never leave the server.
    const [total, students] = await Promise.all([
      withDb(() => prisma.student.count({ where })),
      withDb(() => prisma.student.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          course: true,
          newsletter: true,
          newsletterAt: true,
          createdAt: true,
          // O plano, que a tela não recebia: sem ele o painel não sabia dizer
          // quem é assinante, e era a primeira coisa que eu queria saber.
          plan: true,
          planStatus: true,
          renewsAt: true,
          testResult: true,
          // Newest row from each activity table, so "last active" costs two
          // indexed lookups per student instead of loading their whole history.
          lessons: { select: { completedAt: true }, orderBy: { completedAt: 'desc' }, take: 1 },
          attempts: { select: { answeredAt: true }, orderBy: { answeredAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip: pularAte(filtro),
        take: filtro.porPagina,
      })),
    ])

    const formatted = students.map(s => {
      const marks = [s.lessons[0]?.completedAt, s.attempts[0]?.answeredAt].filter(Boolean) as Date[]
      const lastActiveAt = marks.length ? new Date(Math.max(...marks.map(d => d.getTime()))) : null
      return {
      id: s.id,
      name: s.name,
      email: s.email,
      course: s.course ?? s.testResult?.course ?? null,
      newsletter: s.newsletter,
      newsletterAt: s.newsletterAt,
      hasAccount: Boolean(s.email),
      plan: s.plan,
      planStatus: s.planStatus,
      renewsAt: s.renewsAt,
      selo: seloDoPlano(s),
      lastActiveAt,
      createdAt: s.createdAt,
      testResult: s.testResult
        ? {
            level: s.testResult.level,
            levelName: s.testResult.levelName,
            totalScore: s.testResult.totalScore,
            pct: s.testResult.pct,
            skills: JSON.parse(s.testResult.skills),
            weaknesses: JSON.parse(s.testResult.weaknesses),
            strengths: JSON.parse(s.testResult.strengths),
            recommendation: s.testResult.recommendation,
            course: s.testResult.course,
            createdAt: s.testResult.createdAt,
          }
        : null,
      }
    })

    return NextResponse.json({
      students: formatted,
      total,
      pagina: filtro.pagina,
      porPagina: filtro.porPagina,
      paginas: Math.max(1, Math.ceil(total / filtro.porPagina)),
    })
  } catch (err) {
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

/**
 * Guarda o resultado do teste de nivelamento e cria o aluno.
 *
 * Pública, porque o teste é público. E é por isso que a nota é recalculada
 * AQUI: até agora o navegador mandava o nível, a porcentagem e os pontos
 * fortes já prontos e o servidor gravava sem olhar — um POST à mão bastava
 * para pôr um C2 no painel do professor, com um nome de qualquer tamanho.
 * Agora chegam as RESPOSTAS, e `calculateResult` — que é pura — fecha a
 * nota no servidor.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    const key = callerKey(req, 'create-account')
    if (tooManyAccounts(key)) {
      return NextResponse.json(
        { error: 'Muitos cadastros deste aparelho. Tente de novo mais tarde.' },
        { status: 429 },
      )
    }

    const course = body?.course === 'en' ? 'en' : 'pt'
    const sections = course === 'en' ? SECTIONS_EN : SECTIONS_PT

    const answers = lerRespostas(body?.answers, sections)
    if (!answers) {
      return NextResponse.json({ error: 'Missing or malformed answers' }, { status: 400 })
    }

    const r = calculateResult(answers, sections)
    const level = r.level
    // O nome é a única coisa que o aluno escreve, e vai para a tela do
    // professor: cortado, como em /api/attempts.
    const name = String(body?.name ?? '').trim().slice(0, 80) || 'Student'

    const student = await withDb(() => prisma.student.create({
      data: {
        name,
        // Also on the Student, not only on the TestResult: it is what the course
        // screens read first, and leaving it null made every reader fall back.
        course,
        // De onde veio quem acabou de fazer o teste. Aqui importa mais que no
        // cadastro: o teste de nível é a porta por onde o anúncio deve
        // entrar, porque converte barato e não pede cartão.
        ...normalizar(body?.origem),
        testResult: {
          create: {
            level,
            levelName: NOME_DO_NIVEL[course][level],
            totalScore: r.totalCorrect,
            pct: r.pct,
            skills: JSON.stringify(
              Object.fromEntries(
                Object.entries(r.skillPcts).map(([k, v]) => [k, { correct: r.sectionScores[k], pct: v }])
              )
            ),
            weaknesses: JSON.stringify(r.weaknesses),
            strengths: JSON.stringify(r.strengths),
            recommendation: level,
            course,
          },
        },
      },
      include: { testResult: true },
    }))

    await semearRevisao(student.id, course, answers, sections)

    noteAccountCreated(key)
    return NextResponse.json({ ok: true, studentId: student.id })
  } catch (err) {
    return NextResponse.json({ error: 'Could not save result' }, { status: 500 })
  }
}

/**
 * O teste não acaba na nota: os erros dele viram o plano de revisão.
 *
 * Até aqui a prova media e ia embora. A pessoa via "B1, 18 de 30", lia o
 * gabarito uma vez e entrava num curso que não sabia nada do que ela tinha
 * acabado de errar — enquanto a fila de revisão, que já existe e já funciona,
 * começava vazia e só se enchia depois de muitas unidades feitas.
 *
 * Quais erros e em que ordem é decisão de `errosParaRevisar`, que é pura e
 * tem teste. Aqui ficam as duas que dependem do banco:
 *
 * VENCEM AMANHÃ, não agora — a mesma caixa 1 de quando se erra numa lição
 * (lib/review.ts). A tela de resultado acabou de mostrar a resposta certa,
 * então revisar hoje mediria memória de cinco minutos. O plano do primeiro
 * dia é o gabarito na tela; o da fila começa no segundo.
 *
 * SE DER ERRO AQUI, O CADASTRO NÃO CAI. O aluno já está criado neste ponto, e
 * deixar a exceção subir devolveria 500 para quem acabou de responder trinta
 * questões — a tela ofereceria "tentar de novo" e o segundo POST criaria um
 * SEGUNDO aluno. Fila vazia é perda pequena; resultado perdido, não.
 */
async function semearRevisao(
  studentId: string,
  course: 'en' | 'pt',
  answers: Record<string, (number | null)[]>,
  sections: typeof SECTIONS_EN,
): Promise<void> {
  try {
    const erros = errosParaRevisar(answers, sections, course)
    if (erros.length === 0) return

    const { box, dueAt } = firstSchedule()
    await withDb(() => prisma.reviewItem.createMany({
      data: erros.map(e => ({ ...e, studentId, box, dueAt })),
      skipDuplicates: true,
    }))
  } catch {
    /* Ver o parágrafo acima: o resultado do aluno vale mais que a fila. */
  }
}
