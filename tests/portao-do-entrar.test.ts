import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * /ENTRAR NÃO ACEITA SESSÃO DERRUBADA.
 *
 * Esta tela é o `start_url` do atalho instalado: toda abertura do aplicativo
 * passa por aqui, e quem já está dentro é mandado para o curso em vez de
 * reencontrar o formulário. A régua tem de ser a MESMA do portal
 * (`podeAgirComo`), por dois motivos — com uma régua mais frouxa ("existe
 * cookie") o par vira um pingue-pongue entre as duas telas, e uma sessão que
 * a troca de senha derrubou seria tratada como válida.
 *
 * O `podeAgirComo` desta página era a vigésima das vinte travas que a
 * varredura apagou sem nenhum teste ficar vermelho. O que faltava era chamar
 * a página e olhar para onde ela manda.
 */

const estado = vi.hoisted(() => ({
  cookie: null as string | null,
  aluno: null as { password: string | null; sessionVersion: number } | null,
  explode: false,
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (nome: string) => (nome === 'lk_student' && estado.cookie
      ? { name: nome, value: estado.cookie }
      : undefined),
  }),
}))

vi.mock('@/lib/db', () => ({
  prisma: {
    student: {
      findUnique: async () => {
        if (estado.explode) throw new Error('banco fora do ar')
        return estado.aluno
      },
    },
  },
  withDb: (rodar: () => unknown) => rodar(),
}))

class Desvio extends Error {
  constructor(public para: string) { super('redirect ' + para) }
}
vi.mock('next/navigation', () => ({
  redirect: (para: string) => { throw new Desvio(para) },
}))

import { createStudentToken } from '@/lib/student-auth'
import Entrar from '@/app/entrar/page'

const ALUNO = 'aluno-1'

/** Para onde a tela manda: a rota, ou 'formulário' quando ela não desvia. */
async function abrir(next?: string): Promise<string> {
  try {
    await Entrar({ searchParams: Promise.resolve(next ? { next } : {}) })
    return 'formulário'
  } catch (err) {
    if (err instanceof Desvio) return err.para
    throw err
  }
}

beforeEach(() => {
  process.env.SESSION_SECRET = 'segredo-de-teste-do-entrar'
  estado.cookie = null
  estado.aluno = null
  estado.explode = false
})

describe('o portão do /entrar', () => {
  it('sem cookie, o formulário', async () => {
    expect(await abrir()).toBe('formulário')
  })

  it('sessão boa e aluno na geração atual: vai para o curso', async () => {
    estado.cookie = createStudentToken(ALUNO, 3)
    estado.aluno = { password: 'hash', sessionVersion: 3 }
    expect(await abrir()).toBe(`/learn/${ALUNO}`)
  })

  it('vindo de "assinar", vai para a tela de planos', async () => {
    estado.cookie = createStudentToken(ALUNO, 3)
    estado.aluno = { password: 'hash', sessionVersion: 3 }
    expect(await abrir('assinar')).toBe(`/learn/${ALUNO}/assinar`)
  })

  it('SESSÃO DE GERAÇÃO VELHA: o formulário, e não o curso', async () => {
    // A pessoa trocou a senha justamente porque desconfiou de alguém. Quem
    // copiou o cookie antes da troca tem um token com assinatura boa e
    // geração velha — e é exatamente isto que `podeAgirComo` recusa.
    estado.cookie = createStudentToken(ALUNO, 2)
    estado.aluno = { password: 'hash', sessionVersion: 5 }
    expect(await abrir()).toBe('formulário')
  })

  it('token de outra chave não vale', async () => {
    const outro = process.env.SESSION_SECRET
    process.env.SESSION_SECRET = 'chave-do-atacante'
    const forjado = createStudentToken(ALUNO, 9)
    process.env.SESSION_SECRET = outro
    estado.cookie = forjado
    estado.aluno = { password: 'hash', sessionVersion: 1 }
    expect(await abrir()).toBe('formulário')
  })

  it('cookie de conta apagada: o formulário, e não um 404', async () => {
    // A régua do /learn devolve "pode seguir" quando não acha o aluno, porque
    // lá o certo é a página 404 normal. Aqui isso mandaria quem tem um cookie
    // velho para um 404 em vez do formulário que ela veio usar.
    estado.cookie = createStudentToken(ALUNO, 1)
    estado.aluno = null
    expect(await abrir()).toBe('formulário')
  })

  it('banco fora do ar: o formulário, que é a única coisa aqui que não depende dele', async () => {
    estado.cookie = createStudentToken(ALUNO, 1)
    estado.explode = true
    expect(await abrir()).toBe('formulário')
  })

  it('e o redirecionamento fica FORA do try do banco', async () => {
    // `redirect()` funciona lançando `NEXT_REDIRECT`. Dentro do `try`, o
    // `catch` do banco engoliria o próprio desvio e a pessoa que já está
    // dentro veria o formulário para sempre. Este caso morre se alguém mover
    // o `redirect` para dentro.
    estado.cookie = createStudentToken(ALUNO, 1)
    estado.aluno = { password: 'hash', sessionVersion: 1 }
    expect(await abrir()).toBe(`/learn/${ALUNO}`)
  })
})
