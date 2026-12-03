import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')

/** Comments explain these rules, so they must not be mistaken for code. */
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

function apiRoutes(): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(rel)
      else if (entry.name === 'route.ts') out.push(rel)
    }
  }
  walk('app/api')
  return out
}

const STUDENT_DELETE_ROUTE = 'app/api/students/[id]/route.ts'

/**
 * Models that point at Student. Every one of them has to be cleared before the
 * student row can go, because the foreign keys are RESTRICT.
 */
function modelsReferencingStudent(): string[] {
  const schema = read('prisma/schema.prisma')
  const models: string[] = []
  for (const block of schema.split(/^model\s+/m).slice(1)) {
    const name = block.slice(0, block.indexOf(' ')).trim()
    if (/\bStudent\s+@relation\b/.test(block)) models.push(name)
  }
  return models
}

describe('deleting a student', () => {
  it('finds the tables that reference Student (guards the test itself)', () => {
    const models = modelsReferencingStudent()
    expect(models).toContain('TestResult')
    expect(models).toContain('StudentLesson')
    expect(models).toContain('ExerciseAttempt')
  })

  /**
   * The bug this encodes: adding ExerciseAttempt without extending the delete
   * handler made DELETE /api/students/[id] fail with a 500 for any student who
   * had answered an exercise. The handler used to clear each table by hand, in
   * the order the RESTRICT foreign keys demanded, and this test watched that
   * list — a list nobody remembers to extend.
   *
   * Agora a regra mora no BANCO: as chaves são `onDelete: Cascade`, e o que
   * este teste guarda é isso. Tabela nova ligada a Student sem cascade falha
   * aqui, e não num DELETE que quebra pela metade em produção.
   */
  it('every table that references Student is cascaded, so one delete is enough', () => {
    const schema = read('prisma/schema.prisma')

    for (const model of modelsReferencingStudent()) {
      const block = schema.slice(schema.indexOf(`model ${model} {`))
      const relation = block.slice(0, block.indexOf('\n}'))
        .split('\n')
        .find(line => /\bStudent\s+@relation\b/.test(line)) ?? ''

      expect(
        relation.includes('onDelete: Cascade'),
        `${model} references Student without onDelete: Cascade. ` +
        `DELETE ${STUDENT_DELETE_ROUTE} apaga só o aluno e conta com o cascade, ` +
        `então essa linha bloquearia a exclusão — ou deixaria lixo atrás dela. ` +
        `Ver prisma/migrations/20261203100000_cascade_e_indices.`,
      ).toBe(true)
    }
  })
})

describe('teacher-only handlers check for themselves', () => {
  /**
   * /api/students and /api/results sit in the proxy allowlist so the student
   * portal and the placement test can reach them, which means the proxy cannot
   * protect the teacher-only halves. Each handler must call requireTeacher.
   */
  const teacherOnly: [string, string][] = [
    ['app/api/results/route.ts', 'GET'],
    ['app/api/students/[id]/route.ts', 'DELETE'],
    ['app/api/students/[id]/reset-password/route.ts', 'POST'],
    ['app/api/attempts/route.ts', 'GET'],
    ['app/api/pagamentos/route.ts', 'GET'],
  ]

  it.each(teacherOnly)('%s %s calls requireTeacher', (file, method) => {
    const source = read(file)
    const start = source.indexOf(`export async function ${method}`)
    expect(start, `${file} has no ${method} handler`).toBeGreaterThan(-1)

    // Up to the next exported handler, or the end of the file.
    const rest = source.slice(start + 1)
    const nextExport = rest.indexOf('\nexport async function ')
    const handler = nextExport === -1 ? rest : rest.slice(0, nextExport)

    expect(
      handler.includes('requireTeacher'),
      `${method} in ${file} is reachable without a teacher session: the path is in ` +
      `the proxy allowlist, so the handler itself must call requireTeacher.`,
    ).toBe(true)
  })
})

describe('the public student route does not leak columns', () => {
  /**
   * GET /api/students/[id] is public — the student portal reads it. It used to
   * return the whole row, which started shipping the password hash the moment
   * that column was added. Selecting fields explicitly keeps a new sensitive
   * column from leaking by default.
   */
  it('selects fields explicitly instead of returning the whole row', () => {
    const source = read('app/api/students/[id]/route.ts')
    const getHandler = stripComments(source.slice(
      source.indexOf('export async function GET'),
      source.indexOf('export async function DELETE'),
    ))

    expect(getHandler).toContain('select:')
    expect(
      getHandler.includes('include:'),
      'GET /api/students/[id] is public; `include` returns every scalar column, ' +
      'so a new sensitive field would be served to anyone with the link. Use `select`.',
    ).toBe(false)
    expect(
      getHandler.includes('password'),
      'GET /api/students/[id] must never select or return the password hash.',
    ).toBe(false)
  })
})

describe('the front door', () => {
  const proxy = read('proxy.ts')

  it('lets the public reach the root', () => {
    // The teacher dashboard used to live at "/", so anyone handed the site
    // address met a login form for an account they do not have.
    expect(proxy).toMatch(/PUBLIC_EXACT\.includes\(pathname\)/)
  })

  it('opens the root by exact match, never as a prefix', () => {
    // "/" in the prefix list would make every page on the site public.
    const prefixes = proxy.slice(proxy.indexOf('const PUBLIC_PATHS'), proxy.indexOf('export function proxy'))
    expect(prefixes).not.toMatch(/^\s*'\/',/m)
  })

  it('keeps the teacher dashboard behind the login', () => {
    expect(read('app/painel/page.tsx')).toMatch(/DashboardView/)
    // Only the two public lists; PROTECTED_PREFIXES names it on purpose.
    const allowed = proxy.slice(proxy.indexOf('const PUBLIC_EXACT'), proxy.indexOf('const PROTECTED_PREFIXES'))
    expect(allowed).not.toMatch(/painel/)
  })

  it('serves the course choice at the root, not one of the two courses', () => {
    expect(read('app/page.tsx')).toMatch(/CoursePicker/)
  })

  it('offers both courses from the picker', () => {
    const picker = read('components/CoursePicker.tsx')
    expect(picker).toMatch(/\/test\?lang=en/)
    expect(picker).toMatch(/\/test\?lang=pt/)
  })

  it('opens a prefix only for its own subtree', () => {
    // Plain startsWith would make "/learners-admin" public on the back of
    // "/learn", and nobody would notice until someone did.
    expect(proxy).toMatch(/function isUnder/)
    expect(proxy).toMatch(/pathname === prefix \|\| pathname\.startsWith\(prefix \+ '\/'\)/)
    expect(proxy).not.toMatch(/PUBLIC_PATHS\.some\(p => pathname\.startsWith\(p\)\)/)
  })

  it('lets the link preview card through without a session', () => {
    // Every platform that unfurls a link fetches this anonymously; behind the
    // login it would silently become no preview at all.
    expect(proxy).toMatch(/opengraph-image/)
  })

  it('asks which course instead of assuming one, when the test is opened bare', () => {
    const test = read('app/test/page.tsx')
    expect(test).toMatch(/return <CoursePicker \/>/)
  })
})

describe('what the scan found', () => {
  it('keeps the course PDFs behind a teacher or the student they belong to', () => {
    /**
     * Eles respondiam a quem adivinhasse a URL — o currículo inteiro dado a
     * quem nunca fez conta. O primeiro conserto exigiu `?s=<id>` e conferiu
     * que o id EXISTIA, e isso era quase nada: um id de aluno, qualquer um,
     * inclusive colado de um print, abria as cem unidades dos dois cursos.
     *
     * Agora vale a régua do resto do portal — para quem tem senha, o link não
     * basta — e o professor passa por ser professor.
     */
    for (const route of [
      'app/api/pdf/pt/[mod]/[unit]/route.ts',
      'app/api/pdf/en/[mod]/[unit]/route.ts',
      'app/api/pdf/trilha/[trilha]/route.ts',
    ]) {
      expect(stripComments(read(route)), route).toMatch(/negarSeNaoPuderLerOCurso\(req\)/)
    }

    // A checagem fraca não pode voltar a existir em lugar nenhum.
    expect(stripComments(read('lib/auth.ts'))).not.toMatch(/mayReadCourse/)

    const guarda = stripComments(read('lib/student-guard.ts'))
    expect(guarda).toMatch(/export async function negarSeNaoPuderLerOCurso/)
    expect(guarda).toContain('if (await isTeacher(req)) return null')
  })

  it('o kit de bolso pergunta QUEM antes de perguntar o PLANO', () => {
    /**
     * A ordem invertida fazia duas coisas ruins. Com o id de alguém na mão, o
     * 402 contava se aquela pessoa assina — dado de cliente entregue a quem só
     * adivinhou uma URL. E o PROFESSOR, que não manda `?s=`, recebia "faz
     * parte do plano completo" ao tentar baixar o próprio produto.
     */
    const rota = stripComments(read('app/api/pdf/trilha/[trilha]/route.ts'))
    expect(rota.indexOf('negarSeNaoPuderLerOCurso'))
      .toBeLessThan(rota.indexOf('podeAbrir('))
    expect(rota.indexOf('negarSeNaoPuderLerOCurso'))
      .toBeLessThan(rota.indexOf('402'))
  })

  it('never hands the raw internal error back to the caller', () => {
    // A Prisma connection error carries the database host in its message.
    for (const file of apiRoutes()) {
      expect(read(file), file).not.toMatch(/details: String\((?:err|error)\)/)
    }
  })

  it('slows down a wrong password on both logins', () => {
    for (const route of ['app/api/login/route.ts', 'app/api/student/login/route.ts']) {
      const src = stripComments(read(route))
      expect(src, route).toMatch(/isLockedOut\(/)
      expect(src, route).toMatch(/noteFailure\(/)
    }
  })

  it('tells crawlers to stay out of the learner pages', () => {
    // The link to a learner page is that learner's only credential.
    expect(read('app/robots.ts')).toMatch(/disallow[\s\S]*\/learn\//)
    expect(read('app/learn/layout.tsx')).toMatch(/index: false/)
  })

  it('leaves robots.txt reachable, or the rules are never read', () => {
    const proxy = read('proxy.ts')
    const exact = proxy.slice(proxy.indexOf('const PUBLIC_EXACT'), proxy.indexOf('const PUBLIC_PATHS'))
    expect(exact).toMatch(/'\/robots\.txt'/)
  })

  it('says the page is in the language the learner reads', () => {
    expect(read('app/layout.tsx')).toMatch(/<html lang="pt-BR"/)
  })
})

describe('every page route is accounted for', () => {
  const proxy = read('proxy.ts')

  /** Route paths from the app directory, e.g. "/students/[id]". */
  function pageRoutes(): string[] {
    const out: string[] = []
    const walk = (dir: string, route: string) => {
      for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
        if (entry.isDirectory()) {
          // Route groups and private folders do not appear in the URL.
          const seg = entry.name.startsWith('(') || entry.name.startsWith('_') ? '' : `/${entry.name}`
          walk(`${dir}/${entry.name}`, route + seg)
        } else if (entry.name === 'page.tsx') {
          out.push(route || '/')
        }
      }
    }
    walk('app', '')
    return out
  }

  function listed(name: string): string[] {
    const block = proxy.slice(proxy.indexOf(`const ${name}`))
    const body = block.slice(block.indexOf('['), block.indexOf(']'))
    return [...body.matchAll(/'([^']+)'/g)].map(m => m[1])
  }

  it('leaves no page both unprotected and unlisted', () => {
    // Unknown paths now fall through to the 404 instead of the login, which is
    // only safe while every teacher page is named in the proxy. A new one that
    // is neither public nor protected would be served to anyone, and this is
    // what notices.
    const open = [...listed('PUBLIC_EXACT'), ...listed('PUBLIC_PATHS')]
    const guarded = listed('PROTECTED_PREFIXES')

    const under = (route: string, prefix: string) =>
      route === prefix || route.startsWith(prefix + '/')

    const orphans = pageRoutes().filter(
      route => !open.some(p => under(route, p)) && !guarded.some(p => under(route, p)),
    )
    expect(orphans, 'neither public nor protected — add it to one of the proxy lists').toEqual([])
  })

  it('still sends a teacher page to the login', () => {
    expect(listed('PROTECTED_PREFIXES')).toContain('/painel')
    expect(listed('PROTECTED_PREFIXES')).toContain('/students')
  })
})

describe('the student portal answers honestly', () => {
  const page = read('app/learn/[studentId]/page.tsx')

  it('is a 404 when the learner does not exist', () => {
    // It used to render fine and let the client say "not found" inside a 200,
    // which every crawler and link checker reads as a real page.
    expect(stripComments(page)).toMatch(/notFound\(\)/)
    expect(stripComments(page)).toMatch(/prisma\.student\.findUnique/)
  })

  it('does not turn a database outage into a missing learner', () => {
    // For someone whose link is their only way in, "you do not exist" and "we
    // could not reach the database" are very different sentences.
    const src = stripComments(page)
    expect(src).toMatch(/catch/)
    expect(src).toMatch(/'digest' in err/)
  })

  it('re-throws the notFound signal instead of swallowing it', () => {
    // notFound() works by throwing, so a catch around the lookup would eat it.
    const src = stripComments(page)
    const catchBlock = src.slice(src.indexOf('catch'))
    expect(catchBlock).toMatch(/throw err/)
  })
})
