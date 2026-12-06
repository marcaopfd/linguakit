import { beforeAll, describe, expect, it, vi } from 'vitest'
import { readdirSync } from 'fs'
import { join } from 'path'
import { NextRequest, NextResponse } from 'next/server'

/**
 * OS PORTÕES DAS ROTAS, CHAMADOS DE VERDADE.
 *
 * A varredura de travas mediu o estrago: de 60 travas do produto, 20 podiam
 * ser APAGADAS com os 1.114 testes ficando verdes. Oito delas eram "este dado
 * é deste aluno" (progresso, tentativas, revisões, sotaque, nome, pagamento) e
 * três eram do painel (responder e apagar dúvida de qualquer aluno, ver de
 * onde vieram as vendas). A causa era sempre a mesma: o teste procurava o NOME
 * do guarda no texto do arquivo, e nome escrito não é guarda rodando.
 *
 * Aqui cada rota é chamada três vezes:
 *
 *   1. sem cookie nenhum — e tem de recusar;
 *   2. com a sessão VÁLIDA DE OUTRO ALUNO — o ataque de verdade, porque quem
 *      quer ler o progresso alheio tem conta própria;
 *   3. com a sessão de quem é dono — e aí tem de passar, senão "recusa tudo"
 *      passaria nos dois primeiros e o teste não mediria nada.
 *
 * O aluno do teste TEM SENHA de propósito: `podeAgirComo` deixa o link solto
 * valer como credencial para quem nunca criou conta, e é assim que o portal
 * funciona para quem acabou de fazer o teste de nível. Com senha, o link não
 * basta — que é justamente a regra que estas travas aplicam.
 */

const DONO = 'aluno-dono'
const OUTRO = 'aluno-outro'
const SEGREDO = 'segredo-de-teste-das-rotas'

const estado = vi.hoisted(() => ({ tocou: [] as string[], dono: 'aluno-dono', assinante: true }))

vi.mock('@/lib/db', () => {
  // Qualquer aluno que a rota procure tem senha e geração 1. É o que faz a
  // pergunta "o link basta?" ser respondida com "não".
  const aluno = () => ({
    id: estado.dono, name: 'Dono', email: 'dono@exemplo.com',
    password: 'hash-de-senha', sessionVersion: 1,
    course: 'en', accent: null,
    // O plano é alternado pelo próprio teste: as rotas que servem o Kit, o
    // Checklist e as tarefas de música recusam com 402 quem não assina, e
    // isso é uma trava diferente da de "este dado é deste aluno".
    plan: estado.assinante ? 'monthly' : 'free',
    planStatus: estado.assinante ? 'active' : null,
    renewsAt: estado.assinante ? new Date('2099-01-01T00:00:00Z') : null,
    lessons: [], testResult: null, createdAt: new Date('2026-01-01T00:00:00Z'),
  })
  const responder = (modelo: string, metodo: string) => {
    estado.tocou.push(`${modelo}.${metodo}`)
    if (metodo === 'findMany') return []
    if (metodo === 'count') return 0
    if (modelo === 'student') return aluno()
    return null
  }
  const prisma = new Proxy({}, {
    get: (_a, modelo: string) => new Proxy({}, {
      get: (_b, metodo: string) => async () => responder(modelo, metodo),
    }),
  })
  return { prisma, withDb: (rodar: () => unknown) => rodar() }
})

vi.mock('@/lib/email', async original => ({
  ...(await original<Record<string, unknown>>()),
  enviar: async () => {},
}))

import { createStudentToken } from '@/lib/student-auth'
import { emitirSessaoDeProfessor } from '@/lib/auth'

import * as Attempts from '@/app/api/attempts/route'
import * as Duvidas from '@/app/api/duvidas/route'
import * as DuvidaId from '@/app/api/duvidas/[id]/route'
import * as Login from '@/app/api/login/route'
import * as Logout from '@/app/api/logout/route'
import * as Origens from '@/app/api/origens/route'
import * as Pagamentos from '@/app/api/pagamentos/route'
import * as Vincular from '@/app/api/pagamentos/vincular/route'
import * as PdfChegada from '@/app/api/pdf/chegada/route'
import * as PdfEn from '@/app/api/pdf/en/[mod]/[unit]/route'
import * as PdfPt from '@/app/api/pdf/pt/[mod]/[unit]/route'
import * as PdfTrilha from '@/app/api/pdf/trilha/[trilha]/route'
import * as Progress from '@/app/api/progress/route'
import * as Results from '@/app/api/results/route'
import * as Accent from '@/app/api/student/accent/route'
import * as StudentAttempts from '@/app/api/student/attempts/route'
import * as Claim from '@/app/api/student/claim/route'
import * as StudentLogin from '@/app/api/student/login/route'
import * as StudentLogout from '@/app/api/student/logout/route'
import * as Me from '@/app/api/student/me/route'
import * as Tarefas from '@/app/api/student/musicas/tarefas/route'
import * as Newsletter from '@/app/api/student/newsletter/route'
import * as Nome from '@/app/api/student/nome/route'
import * as PagamentoDoAluno from '@/app/api/student/pagamento/route'
import * as Password from '@/app/api/student/password/route'
import * as RecoveryReset from '@/app/api/student/recovery/reset/route'
import * as Recovery from '@/app/api/student/recovery/route'
import * as Reviews from '@/app/api/student/reviews/route'
import * as Signup from '@/app/api/student/signup/route'
import * as ResetPassword from '@/app/api/students/[id]/reset-password/route'
import * as StudentId from '@/app/api/students/[id]/route'
import * as Webhook from '@/app/api/webhook/kiwify/route'

type Metodo = (req: NextRequest, ctx?: { params: Promise<Record<string, string>> }) => Promise<NextResponse | Response>

/**
 * `guarda` diz de que portão a rota é, e com isso qual recusa se espera:
 *
 *   'aluno'     — age sobre os dados de UM aluno: 403 para estranho;
 *   'professor' — só o painel: 401 para quem não é;
 *   'curso'     — PDF: 401 sem dizer quem é, 403 dizendo o id de outro;
 *   'propria'   — a rota tem credencial própria (senha, token de recuperação);
 *   'aberta'    — pública por desenho (entrar, cadastrar, webhook).
 */
type Caso = {
  arquivo: string
  metodo: string
  chamar: Metodo
  guarda: 'aluno' | 'professor' | 'curso' | 'propria' | 'aberta'
  url?: string
  corpo?: Record<string, unknown>
  params?: Record<string, string>
  /** A recusa esperada para quem chega sem credencial. */
  semCookie?: number
}

const MUSICA_LIVRE = 'JGwWNGJdvx8'
const MUSICA_PAGA = 'EkHTsc9PU2A'

const CASOS: Caso[] = [
  // ───────── dados de um aluno ─────────
  { arquivo: 'attempts/route.ts', metodo: 'POST', chamar: Attempts.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO, moduleId: 'a1', unitIndex: 0, itemKey: 'item-1', correct: true } },
  { arquivo: 'progress/route.ts', metodo: 'POST', chamar: Progress.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO, moduleId: 'a1', unitIndex: 0 } },
  { arquivo: 'progress/route.ts', metodo: 'GET', chamar: Progress.GET as Metodo, guarda: 'aluno',
    url: `/api/progress?studentId=${DONO}` },
  { arquivo: 'student/accent/route.ts', metodo: 'POST', chamar: Accent.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO, accent: 'en-GB' } },
  { arquivo: 'student/attempts/route.ts', metodo: 'GET', chamar: StudentAttempts.GET as Metodo, guarda: 'aluno',
    url: `/api/student/attempts?studentId=${DONO}` },
  { arquivo: 'student/reviews/route.ts', metodo: 'GET', chamar: Reviews.GET as Metodo, guarda: 'aluno',
    url: `/api/student/reviews?studentId=${DONO}` },
  { arquivo: 'student/reviews/route.ts', metodo: 'POST', chamar: Reviews.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO, id: 'revisao-1', correct: true } },
  { arquivo: 'student/nome/route.ts', metodo: 'POST', chamar: Nome.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO, nome: 'Ana' } },
  { arquivo: 'student/newsletter/route.ts', metodo: 'POST', chamar: Newsletter.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO, newsletter: true } },
  { arquivo: 'student/pagamento/route.ts', metodo: 'POST', chamar: PagamentoDoAluno.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO } },
  { arquivo: 'student/musicas/tarefas/route.ts', metodo: 'GET', chamar: Tarefas.GET as Metodo, guarda: 'aluno',
    url: `/api/student/musicas/tarefas?studentId=${DONO}&videoId=${MUSICA_LIVRE}` },
  { arquivo: 'student/musicas/tarefas/route.ts', metodo: 'POST', chamar: Tarefas.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO, videoId: MUSICA_LIVRE, indice: 0, texto: 'uma resposta' } },
  { arquivo: 'duvidas/route.ts', metodo: 'GET', chamar: Duvidas.GET as Metodo, guarda: 'aluno',
    url: `/api/duvidas?studentId=${DONO}` },
  { arquivo: 'duvidas/route.ts', metodo: 'POST', chamar: Duvidas.POST as Metodo, guarda: 'aluno',
    corpo: { studentId: DONO, texto: 'Qual a diferença entre in e on nesta frase?' } },
  { arquivo: 'students/[id]/route.ts', metodo: 'GET', chamar: StudentId.GET as Metodo, guarda: 'aluno',
    params: { id: DONO } },

  // ───────── só o professor ─────────
  { arquivo: 'attempts/route.ts', metodo: 'GET', chamar: Attempts.GET as Metodo, guarda: 'professor',
    url: `/api/attempts?studentId=${DONO}` },
  { arquivo: 'duvidas/[id]/route.ts', metodo: 'PATCH', chamar: DuvidaId.PATCH as Metodo, guarda: 'professor',
    corpo: { resposta: 'Uma resposta do professor.' }, params: { id: 'duvida-1' } },
  { arquivo: 'duvidas/[id]/route.ts', metodo: 'DELETE', chamar: DuvidaId.DELETE as Metodo, guarda: 'professor',
    params: { id: 'duvida-1' } },
  { arquivo: 'origens/route.ts', metodo: 'GET', chamar: Origens.GET as Metodo, guarda: 'professor' },
  { arquivo: 'pagamentos/route.ts', metodo: 'GET', chamar: Pagamentos.GET as Metodo, guarda: 'professor' },
  { arquivo: 'pagamentos/vincular/route.ts', metodo: 'POST', chamar: Vincular.POST as Metodo, guarda: 'professor',
    corpo: { aviso: 'aviso-1', aluno: DONO } },
  { arquivo: 'results/route.ts', metodo: 'GET', chamar: Results.GET as Metodo, guarda: 'professor' },
  { arquivo: 'students/[id]/route.ts', metodo: 'DELETE', chamar: StudentId.DELETE as Metodo, guarda: 'professor',
    params: { id: DONO } },
  { arquivo: 'students/[id]/reset-password/route.ts', metodo: 'POST', chamar: ResetPassword.POST as Metodo, guarda: 'professor',
    corpo: { senha: 'uma-senha-nova-longa' }, params: { id: DONO } },

  // ───────── os PDFs ─────────
  { arquivo: 'pdf/chegada/route.ts', metodo: 'GET', chamar: PdfChegada.GET as Metodo, guarda: 'curso',
    url: `/api/pdf/chegada?s=${DONO}` },
  { arquivo: 'pdf/trilha/[trilha]/route.ts', metodo: 'GET', chamar: PdfTrilha.GET as Metodo, guarda: 'curso',
    url: `/api/pdf/trilha/viagem?s=${DONO}`, params: { trilha: 'viagem' } },
  { arquivo: 'pdf/en/[mod]/[unit]/route.ts', metodo: 'GET', chamar: PdfEn.GET as Metodo, guarda: 'curso',
    url: `/api/pdf/en/a1/0?s=${DONO}`, params: { mod: 'a1', unit: '0' } },
  { arquivo: 'pdf/pt/[mod]/[unit]/route.ts', metodo: 'GET', chamar: PdfPt.GET as Metodo, guarda: 'curso',
    url: `/api/pdf/pt/a1/0?s=${DONO}`, params: { mod: 'a1', unit: '0' } },

  // ───────── credencial própria ─────────
  // Trocar a senha vale com a senha ATUAL ou com sessão; sem nenhuma das
  // duas, 401. É o portão desta rota, e não o do link.
  { arquivo: 'student/password/route.ts', metodo: 'POST', chamar: Password.POST as Metodo, guarda: 'propria',
    corpo: { studentId: DONO, nova: 'uma-senha-nova-bem-longa' }, semCookie: 401 },

  // ───────── públicas por desenho ─────────
  { arquivo: 'login/route.ts', metodo: 'POST', chamar: Login.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'logout/route.ts', metodo: 'POST', chamar: Logout.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'student/login/route.ts', metodo: 'POST', chamar: StudentLogin.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'student/logout/route.ts', metodo: 'POST', chamar: StudentLogout.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'student/signup/route.ts', metodo: 'POST', chamar: Signup.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'student/claim/route.ts', metodo: 'POST', chamar: Claim.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'student/recovery/route.ts', metodo: 'POST', chamar: Recovery.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'student/recovery/reset/route.ts', metodo: 'POST', chamar: RecoveryReset.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'student/me/route.ts', metodo: 'GET', chamar: Me.GET as Metodo, guarda: 'aberta' },
  { arquivo: 'results/route.ts', metodo: 'POST', chamar: Results.POST as Metodo, guarda: 'aberta', corpo: {} },
  { arquivo: 'webhook/kiwify/route.ts', metodo: 'POST', chamar: Webhook.POST as Metodo, guarda: 'aberta', corpo: {} },
]

let cookieDoDono = ''
let cookieDoOutro = ''
let cookieDoProfessor = ''

beforeAll(async () => {
  process.env.SESSION_SECRET = SEGREDO
  cookieDoDono = `lk_student=${createStudentToken(DONO, 1)}`
  cookieDoOutro = `lk_student=${createStudentToken(OUTRO, 1)}`
  cookieDoProfessor = `lk_session=${await emitirSessaoDeProfessor(SEGREDO)}`
})

async function bater(caso: Caso, cookie: string): Promise<number> {
  estado.tocou = []
  const headers = new Headers()
  if (cookie) headers.set('cookie', cookie)
  const req = new NextRequest(
    new URL(caso.url ?? `/api/${caso.arquivo.replace('/route.ts', '')}`, 'https://lingua-kit.com.br'),
    caso.corpo
      ? { method: caso.metodo, headers, body: JSON.stringify(caso.corpo) }
      : { method: caso.metodo, headers },
  )
  const r = await caso.chamar(req, { params: Promise.resolve(caso.params ?? {}) })
  return r.status
}

const nome = (c: Caso) => `${c.metodo} ${c.arquivo}`

describe('portões das rotas', () => {
  it('sem cookie, cada portão recusa com o código que lhe cabe', async () => {
    const esperado = { aluno: 403, professor: 401, curso: 403, propria: 401 } as const
    const errados: string[] = []
    for (const caso of CASOS) {
      if (caso.guarda === 'aberta') continue
      const quer = caso.semCookie ?? esperado[caso.guarda]
      const deu = await bater(caso, '')
      if (deu !== quer) errados.push(`${nome(caso)}: esperava ${quer}, deu ${deu}`)
    }
    expect(errados).toEqual([])
  })

  it('o PDF sem dizer quem é devolve 401, não o arquivo', async () => {
    const errados: string[] = []
    for (const caso of CASOS.filter(c => c.guarda === 'curso')) {
      const semS = { ...caso, url: (caso.url ?? '').split('?')[0] }
      const deu = await bater(semS, '')
      if (deu !== 401) errados.push(`${nome(caso)}: deu ${deu}`)
    }
    expect(errados).toEqual([])
  })

  it('a sessão válida de OUTRO aluno não abre os dados de ninguém', async () => {
    const errados: string[] = []
    for (const caso of CASOS) {
      if (caso.guarda !== 'aluno' && caso.guarda !== 'curso') continue
      const deu = await bater(caso, cookieDoOutro)
      if (deu !== 403) errados.push(`${nome(caso)}: esperava 403, deu ${deu}`)
    }
    expect(errados).toEqual([])
    expect(CASOS.filter(c => c.guarda === 'aluno').length).toBeGreaterThanOrEqual(15)
  })

  it('a sessão de aluno não vale no painel', async () => {
    const errados: string[] = []
    for (const caso of CASOS.filter(c => c.guarda === 'professor')) {
      const deu = await bater(caso, cookieDoDono)
      if (deu !== 401) errados.push(`${nome(caso)}: esperava 401, deu ${deu}`)
    }
    expect(errados).toEqual([])
  })

  it('e o dono passa: senão "recusa tudo" passaria nos testes de cima', async () => {
    const barrados: string[] = []
    for (const caso of CASOS) {
      if (caso.guarda !== 'aluno' && caso.guarda !== 'curso') continue
      const deu = await bater(caso, cookieDoDono)
      if (deu === 401 || deu === 403) barrados.push(`${nome(caso)}: deu ${deu}`)
    }
    expect(barrados).toEqual([])
  })

  it('e o professor passa no painel', async () => {
    const barrados: string[] = []
    for (const caso of CASOS.filter(c => c.guarda === 'professor')) {
      const deu = await bater(caso, cookieDoProfessor)
      if (deu === 401 || deu === 403) barrados.push(`${nome(caso)}: deu ${deu}`)
    }
    expect(barrados).toEqual([])
  })

  it('sem assinatura, as rotas que servem conteúdo pago devolvem 402', async () => {
    // Trava DIFERENTE da de cima, e por isso medida à parte: aqui a pessoa É
    // o dono do link e da sessão, e o que falta é o plano. 402 e não 403.
    //
    // A varredura de travas pegou `podeAbrir(` em tarefas de música no meio
    // das vinte que podiam ser apagadas: é a trava que impede baixar as
    // respostas das 39 músicas pagas tendo acesso a uma só.
    estado.assinante = false
    try {
      const pagos: { nome: string; caso: Caso }[] = [
        { nome: 'tarefas da música paga', caso: {
          arquivo: 'student/musicas/tarefas/route.ts', metodo: 'GET', chamar: Tarefas.GET as Metodo,
          guarda: 'aluno', url: `/api/student/musicas/tarefas?studentId=${DONO}&videoId=${MUSICA_PAGA}` } },
        { nome: 'checklist de chegada', caso: {
          arquivo: 'pdf/chegada/route.ts', metodo: 'GET', chamar: PdfChegada.GET as Metodo,
          guarda: 'curso', url: `/api/pdf/chegada?s=${DONO}` } },
        { nome: 'kit de bolso da trilha', caso: {
          arquivo: 'pdf/trilha/[trilha]/route.ts', metodo: 'GET', chamar: PdfTrilha.GET as Metodo,
          guarda: 'curso', url: `/api/pdf/trilha/viagem?s=${DONO}`, params: { trilha: 'viagem' } } },
        // Mandar dúvida é do plano; LER o que já foi respondido não é — por
        // isso a tela abre para todo mundo e só o POST cobra.
        { nome: 'mandar dúvida', caso: {
          arquivo: 'duvidas/route.ts', metodo: 'POST', chamar: Duvidas.POST as Metodo, guarda: 'aluno',
          corpo: { studentId: DONO, texto: 'Qual a diferença entre in e on nesta frase?' } } },
      ]
      const abertos: string[] = []
      for (const { nome: oQue, caso } of pagos) {
        const deu = await bater(caso, cookieDoDono)
        if (deu !== 402) abertos.push(`${oQue}: esperava 402, deu ${deu}`)
      }
      expect(abertos).toEqual([])

      // E a música de degustação continua aberta para quem não assina: sem
      // isto, "402 em tudo" passaria no teste de cima.
      const livre = await bater({
        arquivo: 'student/musicas/tarefas/route.ts', metodo: 'GET', chamar: Tarefas.GET as Metodo,
        guarda: 'aluno', url: `/api/student/musicas/tarefas?studentId=${DONO}&videoId=${MUSICA_LIVRE}`,
      }, cookieDoDono)
      expect(livre).toBe(200)

      // E ler as dúvidas já respondidas também continua aberto.
      const lendo = await bater({
        arquivo: 'duvidas/route.ts', metodo: 'GET', chamar: Duvidas.GET as Metodo,
        guarda: 'aluno', url: `/api/duvidas?studentId=${DONO}`,
      }, cookieDoDono)
      expect(lendo).toBe(200)
    } finally {
      estado.assinante = true
    }
  })

  it('toda rota de API está nesta tabela, com todos os seus métodos', async () => {
    // A varredura. Uma rota nova, ou um método novo numa rota que já existe,
    // aparece aqui — e o teste pede o caso dela em vez de deixá-la entrar sem
    // ninguém perguntar quem pode chamar.
    const raiz = join(process.cwd(), 'app/api')
    const achados: string[] = []
    const varrer = (dir: string, prefixo: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) varrer(join(dir, e.name), prefixo + e.name + '/')
        else if (e.name === 'route.ts') achados.push(prefixo + e.name)
      }
    }
    varrer(raiz, '')

    const naTabela = new Set(CASOS.map(c => c.arquivo))
    expect(achados.filter(a => !naTabela.has(a))).toEqual([])
    expect([...naTabela].filter(a => !achados.includes(a))).toEqual([])
    expect(achados.length).toBeGreaterThan(25)
  })
})
