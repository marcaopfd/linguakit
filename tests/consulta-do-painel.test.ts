import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { NextRequest } from 'next/server'

/**
 * AS CONSULTAS DO PAINEL PEDEM O QUE A TELA USA, E NÃO MAIS.
 *
 * `GET /api/attempts` buscava `findMany` sem `select` e sem `take`, e mandava
 * o array inteiro como JSON. Cada linha trazia `question`, `answer` e
 * `expected` por extenso, mais um `id` e um `studentId` que a tela nunca lê —
 * cerca de 1 MB no pior caso, para abrir a página de um aluno.
 *
 * O teste não lê o código da rota: ele CHAMA a rota com um prisma que anota a
 * consulta recebida, e confere a consulta que saiu. E compara as colunas
 * pedidas com o tipo `Attempt` da tela, que é o contrato entre as duas — uma
 * coluna que a tela passe a usar e a rota não peça chega como `undefined`, que
 * em JSX não quebra nada: só aparece vazio.
 */

const consultas = vi.hoisted(() => ({ ultima: null as Record<string, unknown> | null }))

vi.mock('@/lib/db', () => {
  const prisma = new Proxy({}, {
    get: () => new Proxy({}, {
      get: (_a, metodo: string) => async (args: Record<string, unknown>) => {
        if (metodo === 'findMany') { consultas.ultima = args; return [] }
        return null
      },
    }),
  })
  return { prisma, withDb: (rodar: () => unknown) => rodar() }
})

vi.mock('@/lib/auth', async original => ({
  ...(await original<Record<string, unknown>>()),
  // Quem é professor tem teste próprio (tests/teacher-auth.test.ts e o
  // portões-das-rotas). Aqui o assunto é a consulta.
  requireTeacher: async () => null,
}))

import { GET } from '@/app/api/attempts/route'

const raiz = process.cwd()

/** As colunas que a tela declara no tipo `Attempt`. */
function colunasDaTela(): string[] {
  const texto = readFileSync(join(raiz, 'app/students/[id]/view.tsx'), 'utf-8')
  const bloco = texto.match(/type Attempt = \{([\s\S]*?)\n\}/)
  if (!bloco) throw new Error('não achei o tipo Attempt na tela do painel')
  return [...bloco[1].matchAll(/^\s*(\w+)[?]?:/gm)].map(m => m[1]).sort()
}

type Consulta = Record<string, unknown> | null

async function chamar(url: string): Promise<{ status: number; consulta: Consulta }> {
  consultas.ultima = null
  const r = await GET(new NextRequest(new URL(url, 'https://lingua-kit.com.br')))
  // Anotado porque o TypeScript não vê a escrita que acontece dentro da rota,
  // pelo mock do prisma, e estreitaria o tipo para `null`.
  return { status: r.status, consulta: consultas.ultima as Consulta }
}

beforeEach(() => { consultas.ultima = null })

describe('GET /api/attempts', () => {
  it('pede exatamente as colunas que a tela do painel declara', async () => {
    const { status, consulta } = await chamar('/api/attempts?studentId=aluno-1')
    expect(status).toBe(200)

    const select = consulta?.select as Record<string, boolean> | undefined
    expect(select, 'a consulta não tem select').toBeTruthy()

    const pedidas = Object.keys(select!).sort()
    expect(pedidas).toEqual(colunasDaTela())
  })

  it('não traz o id nem o studentId, que a tela nunca lê', async () => {
    const { consulta } = await chamar('/api/attempts?studentId=aluno-1')
    const select = consulta?.select as Record<string, boolean>
    expect(select.id).toBeUndefined()
    expect(select.studentId).toBeUndefined()
  })

  it('tem teto, e o teto fica acima do tamanho do conteúdo', async () => {
    const { consulta } = await chamar('/api/attempts?studentId=aluno-1')
    const take = consulta?.take as number | undefined
    expect(take, 'a consulta não tem take').toBeTypeOf('number')
    // Uma linha por item, pelo índice único. O teto tem de ser rede e não
    // corte: cortar de verdade faria a porcentagem de acerto da tela ficar
    // errada em silêncio.
    expect(take!).toBeGreaterThan(5000)
  })

  it('e continua ordenando pela mais recente', async () => {
    const { consulta } = await chamar('/api/attempts?studentId=aluno-1')
    expect(consulta?.orderBy).toEqual({ answeredAt: 'desc' })
  })

  it('só as tentativas do aluno pedido', async () => {
    const { consulta } = await chamar('/api/attempts?studentId=aluno-7')
    expect(consulta?.where).toEqual({ studentId: 'aluno-7' })
  })

  it('sem studentId, 400 e nenhuma consulta', async () => {
    const { status, consulta } = await chamar('/api/attempts')
    expect(status).toBe(400)
    expect(consulta).toBeNull()
  })
})
