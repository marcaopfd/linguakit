import { describe, expect, it, vi } from 'vitest'
import { readdirSync } from 'fs'
import { join } from 'path'

/**
 * O PAYWALL, CHAMADO DE VERDADE.
 *
 * Os testes de paywall que existiam liam o código como texto: procuravam
 * `motivoDoBloqueio(` no arquivo da página. Isso prova que o nome está
 * escrito, não que a trava roda — e a varredura de travas mediu o custo:
 * apagar a linha `if (bloqueio) return <Paywall …>` das páginas de módulo, de
 * lição e de música deixava os 1.114 testes VERDES. Quatro telas pagas
 * abrindo de graça, sem uma única falha.
 *
 * Aqui cada página do portal é importada e EXECUTADA, com o banco trocado por
 * um que devolve o aluno que o caso quer, e o que se confere é o que ela
 * devolve: a tela do plano, a tela de verdade, ou 404.
 *
 * As duas metades importam. Só "aluno sem plano vê o paywall" passaria com uma
 * página que devolve paywall para todo mundo — por isso toda rota é chamada
 * também com um assinante, e aí o paywall é que não pode aparecer.
 */

const ALUNO_BASE = {
  id: 'aluno-1',
  name: 'Teste',
  email: 'teste@exemplo.com',
  course: 'en' as string | null,
  accent: null,
  lessons: [] as { moduleId: string; unitIndex: number }[],
  testResult: null,
  password: null,
  sessionVersion: 0,
  billingRef: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
}

const SEM_PLANO = { ...ALUNO_BASE, plan: 'free', planStatus: null, renewsAt: null }
const ASSINANTE = {
  ...ALUNO_BASE,
  plan: 'monthly',
  planStatus: 'active',
  // Bem no futuro: `assinaturaValendo` olha a data, e um teste que vence
  // sozinho em algum mês é pior do que nenhum teste.
  renewsAt: new Date('2099-01-01T00:00:00Z'),
}

const estado = vi.hoisted(() => ({ aluno: null as unknown }))

// O banco inteiro, trocado por um objeto que responde a qualquer modelo e
// qualquer método: a página pede `student.findUnique`, `question.findMany` ou
// o que vier, e recebe uma resposta vazia e previsível. Sem isto o teste
// precisaria conhecer de antemão cada consulta de cada tela — e seria ele, não
// a tela, que ficaria desatualizado.
vi.mock('@/lib/db', () => {
  const responder = (modelo: string, metodo: string) => {
    if (metodo === 'findMany') return []
    if (metodo === 'count') return 0
    if (modelo === 'student') return estado.aluno
    return null
  }
  const prisma = new Proxy({}, {
    get: (_alvo, modelo: string) => new Proxy({}, {
      get: (_a2, metodo: string) => async () => responder(modelo, metodo),
    }),
  })
  return { prisma, withDb: (rodar: () => unknown) => rodar() }
})

// Quem já está autenticado: o portão da sessão tem teste próprio
// (tests/portao-do-aluno.test.ts) e aqui ele só estorvaria.
vi.mock('@/lib/student-guard', () => ({ precisaEntrarNaConta: async () => false }))

class Desvio extends Error {
  constructor(public para: string) { super('redirect ' + para) }
}
class NaoAchou extends Error {}

vi.mock('next/navigation', () => ({
  redirect: (para: string) => { throw new Desvio(para) },
  notFound: () => { throw new NaoAchou('notFound') },
}))

import { Paywall } from '@/components/Paywall'

import Portal from '@/app/learn/[studentId]/page'
import Assinar from '@/app/learn/[studentId]/assinar/page'
import Conta from '@/app/learn/[studentId]/conta/page'
import Conversa from '@/app/learn/[studentId]/conversa/[mod]/[unit]/page'
import Duvidas from '@/app/learn/[studentId]/duvidas/page'
import Licao from '@/app/learn/[studentId]/lesson/[mod]/[unit]/page'
import Modulo from '@/app/learn/[studentId]/module/[id]/page'
import Musica from '@/app/learn/[studentId]/musicas/[videoId]/page'
import Musicas from '@/app/learn/[studentId]/musicas/page'
import Palavra from '@/app/learn/[studentId]/palavra/page'
import Praticar from '@/app/learn/[studentId]/praticar/[mod]/[unit]/page'
import Revisar from '@/app/learn/[studentId]/revisar/page'
import LicaoDaTrilha from '@/app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/page'
import ModuloDaTrilha from '@/app/learn/[studentId]/trilha/[trilha]/[modulo]/page'
import Trilha from '@/app/learn/[studentId]/trilha/[trilha]/page'

type Pagina = (args: { params: Promise<Record<string, string>> }) => Promise<unknown>

/**
 * `espera` é o que a tela deve fazer com um aluno SEM plano.
 *
 *   'paywall' — conteúdo pago: tem de devolver a tela do plano;
 *   'aberta'  — abre para todo mundo, de propósito.
 *
 * `arquivo` é a chave da varredura de baixo: uma página nova no portal que
 * não apareça nesta tabela derruba o teste em vez de entrar sem ninguém
 * perguntar se ela é paga.
 */
const ROTAS: {
  nome: string
  arquivo: string
  pagina: Pagina
  params: Record<string, string>
  espera: 'paywall' | 'aberta'
}[] = [
  { nome: 'portal', arquivo: 'page.tsx', pagina: Portal as Pagina, params: {}, espera: 'aberta' },
  { nome: 'assinar', arquivo: 'assinar/page.tsx', pagina: Assinar as Pagina, params: {}, espera: 'aberta' },
  { nome: 'conta', arquivo: 'conta/page.tsx', pagina: Conta as Pagina, params: {}, espera: 'aberta' },
  { nome: 'palavra do dia', arquivo: 'palavra/page.tsx', pagina: Palavra as Pagina, params: {}, espera: 'aberta' },
  { nome: 'revisar', arquivo: 'revisar/page.tsx', pagina: Revisar as Pagina, params: {}, espera: 'aberta' },
  { nome: 'lista de músicas', arquivo: 'musicas/page.tsx', pagina: Musicas as Pagina, params: {}, espera: 'aberta' },
  { nome: 'dúvidas', arquivo: 'duvidas/page.tsx', pagina: Duvidas as Pagina, params: {}, espera: 'aberta' },

  // Curso geral: aberto de propósito, e é o que o teste de posicionamento
  // promete na página de vendas.
  { nome: 'módulo do curso', arquivo: 'module/[id]/page.tsx', pagina: Modulo as Pagina, params: { id: 'a1' }, espera: 'aberta' },
  { nome: 'lição do curso', arquivo: 'lesson/[mod]/[unit]/page.tsx', pagina: Licao as Pagina, params: { mod: 'a1', unit: '0' }, espera: 'aberta' },
  { nome: 'praticar', arquivo: 'praticar/[mod]/[unit]/page.tsx', pagina: Praticar as Pagina, params: { mod: 'a1', unit: '0' }, espera: 'aberta' },
  { nome: 'conversa', arquivo: 'conversa/[mod]/[unit]/page.tsx', pagina: Conversa as Pagina, params: { mod: 'a1', unit: '0' }, espera: 'aberta' },

  // A capa da trilha mostra a lista de módulos com o cadeado desenhado; ela
  // não serve conteúdo, então abre.
  { nome: 'capa da trilha', arquivo: 'trilha/[trilha]/page.tsx', pagina: Trilha as Pagina, params: { trilha: 'viagem' }, espera: 'aberta' },

  // O módulo 1 é a amostra: aberto de propósito, para a pessoa saber o que
  // está comprando.
  { nome: 'trilha, módulo 1 (amostra)', arquivo: 'trilha/[trilha]/[modulo]/page.tsx', pagina: ModuloDaTrilha as Pagina, params: { trilha: 'viagem', modulo: 'viagem-1' }, espera: 'aberta' },
  { nome: 'trilha, lição do módulo 1 (amostra)', arquivo: 'trilha/[trilha]/[modulo]/[licao]/page.tsx', pagina: LicaoDaTrilha as Pagina, params: { trilha: 'viagem', modulo: 'viagem-1', licao: '0' }, espera: 'aberta' },
  // Uma das quarenta músicas é a degustação.
  { nome: 'música de degustação', arquivo: 'musicas/[videoId]/page.tsx', pagina: Musica as Pagina, params: { videoId: 'JGwWNGJdvx8' }, espera: 'aberta' },

  // E AQUI COMEÇA O QUE É PAGO.
  { nome: 'trilha, módulo 2', arquivo: 'trilha/[trilha]/[modulo]/page.tsx', pagina: ModuloDaTrilha as Pagina, params: { trilha: 'viagem', modulo: 'viagem-2' }, espera: 'paywall' },
  { nome: 'trilha, lição do módulo 2', arquivo: 'trilha/[trilha]/[modulo]/[licao]/page.tsx', pagina: LicaoDaTrilha as Pagina, params: { trilha: 'viagem', modulo: 'viagem-2', licao: '0' }, espera: 'paywall' },
  { nome: 'trilha morar-fora, módulo 3', arquivo: 'trilha/[trilha]/[modulo]/page.tsx', pagina: ModuloDaTrilha as Pagina, params: { trilha: 'morar-fora', modulo: 'morar-3' }, espera: 'paywall' },
  { nome: 'música paga', arquivo: 'musicas/[videoId]/page.tsx', pagina: Musica as Pagina, params: { videoId: 'EkHTsc9PU2A' }, espera: 'paywall' },
]

async function abrir(rota: typeof ROTAS[number], aluno: unknown) {
  estado.aluno = aluno
  try {
    return { tela: await rota.pagina({ params: Promise.resolve({ studentId: 'aluno-1', ...rota.params }) }) }
  } catch (err) {
    if (err instanceof NaoAchou) return { erro: '404' as const }
    if (err instanceof Desvio) return { erro: ('desvio para ' + err.para) as string }
    throw err
  }
}

function ehPaywall(tela: unknown): boolean {
  return !!tela && typeof tela === 'object' && (tela as { type?: unknown }).type === Paywall
}

describe('o paywall responde quando chamado', () => {
  it('nenhuma rota do portal devolve 404 ou desvio nos casos do teste', async () => {
    // Guarda contra o pior modo de falha deste arquivo: se um id de módulo
    // mudar, a página cai em `notFound()` antes de chegar ao paywall, e todo
    // "não vazou conteúdo pago" passaria por acidente.
    const quebradas: string[] = []
    for (const rota of ROTAS) {
      for (const aluno of [SEM_PLANO, ASSINANTE]) {
        const r = await abrir(rota, aluno)
        if ('erro' in r) quebradas.push(`${rota.nome}: ${r.erro}`)
      }
    }
    expect(quebradas).toEqual([])
  })

  it('sem plano, o conteúdo pago devolve a tela do plano', async () => {
    const abriu: string[] = []
    for (const rota of ROTAS.filter(r => r.espera === 'paywall')) {
      const { tela } = await abrir(rota, SEM_PLANO)
      if (!ehPaywall(tela)) abriu.push(rota.nome)
    }
    expect(abriu).toEqual([])
    expect(ROTAS.filter(r => r.espera === 'paywall').length).toBeGreaterThanOrEqual(4)
  })

  it('o que é de graça continua de graça sem plano', async () => {
    const fechou: string[] = []
    for (const rota of ROTAS.filter(r => r.espera === 'aberta')) {
      const { tela } = await abrir(rota, SEM_PLANO)
      if (ehPaywall(tela)) fechou.push(rota.nome)
    }
    expect(fechou).toEqual([])
  })

  it('com assinatura valendo, nenhuma rota devolve a tela do plano', async () => {
    const fechou: string[] = []
    for (const rota of ROTAS) {
      const { tela } = await abrir(rota, ASSINANTE)
      if (ehPaywall(tela)) fechou.push(rota.nome)
    }
    expect(fechou).toEqual([])
  })

  it('mandar dúvida é do plano, e a tela recebe o motivo', async () => {
    // Esta página abre para todo mundo de propósito — ler a resposta que já
    // foi dada não é do plano. O que é do plano é MANDAR, e a trava chega à
    // tela como uma propriedade em vez de uma troca de tela.
    const rota = ROTAS.find(r => r.nome === 'dúvidas')!
    const sem = await abrir(rota, SEM_PLANO)
    const com = await abrir(rota, ASSINANTE)
    const motivo = (t: unknown) => (t as { props?: { bloqueio?: unknown } })?.props?.bloqueio
    expect(motivo(sem.tela)).toBeTruthy()
    expect(motivo(com.tela)).toBeNull()
  })

  it('toda página do portal está nesta tabela', async () => {
    // A varredura: uma tela nova em app/learn aparece aqui e o teste pede o
    // caso dela. Sem isto, a próxima página paga entraria sem ninguém
    // perguntar se ela cobra.
    const raiz = join(process.cwd(), 'app/learn/[studentId]')
    const achadas: string[] = []
    const varrer = (dir: string, prefixo: string) => {
      for (const entrada of readdirSync(dir, { withFileTypes: true })) {
        if (entrada.isDirectory()) varrer(join(dir, entrada.name), prefixo + entrada.name + '/')
        else if (entrada.name === 'page.tsx') achadas.push(prefixo + entrada.name)
      }
    }
    varrer(raiz, '')

    const naTabela = new Set(ROTAS.map(r => r.arquivo))
    expect(achadas.filter(a => !naTabela.has(a))).toEqual([])
    // E o contrário: um arquivo da tabela que não existe mais é um caso que
    // deixou de medir qualquer coisa.
    expect([...naTabela].filter(a => !achadas.includes(a))).toEqual([])
    expect(achadas.length).toBeGreaterThan(10)
  })
})
