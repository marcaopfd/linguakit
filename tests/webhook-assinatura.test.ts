import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHmac } from 'crypto'
import { NextRequest } from 'next/server'

/**
 * A ASSINATURA DO WEBHOOK, CONFERIDA DE VERDADE.
 *
 * Este endpoint é público por necessidade: é a Kiwify que chama, não o aluno.
 * A assinatura HMAC é a única coisa entre um aviso de pagamento e alguém
 * liberando o plano de graça com um `curl`.
 *
 * O teste que existia procurava o texto `assinaturaConfere(corpo` no arquivo
 * e exigia que estivesse presente. Só que a DECLARAÇÃO da função também casa
 * com esse texto — então apagar a CHAMADA deixava o teste verde. Foi medido:
 * removida a linha `if (!assinaturaConfere(...)) return 401`, os 1.114 testes
 * passavam. Qualquer pessoa com o endereço do webhook podia se dar um plano.
 *
 * Aqui o endpoint é chamado. Corpo forjado entra, e o que se confere é o
 * código da resposta e se o banco foi tocado.
 */

const SEGREDO = 'segredo-de-teste-nao-usado-em-producao'

const estado = vi.hoisted(() => ({
  chamadas: [] as string[],
  cartas: [] as string[],
}))

vi.mock('@/lib/db', () => {
  const responder = (modelo: string, metodo: string) => {
    estado.chamadas.push(`${modelo}.${metodo}`)
    if (metodo === 'count') return 0
    if (metodo === 'create') return { id: 'aviso-1', appliedAt: null }
    return null
  }
  const prisma = new Proxy({}, {
    get: (_a, modelo: string) => new Proxy({}, {
      get: (_b, metodo: string) => async () => responder(modelo, metodo),
    }),
  })
  return { prisma, withDb: (rodar: () => unknown) => rodar() }
})

// Só `enviar` é trocado: o resto do módulo (`moldar`, que monta o HTML) é o
// de verdade, e é usado pelos próprios modelos de carta.
vi.mock('@/lib/email', async original => ({
  ...(await original<Record<string, unknown>>()),
  enviar: async ({ para }: { para: string }) => { estado.cartas.push(para) },
}))

import { POST } from '@/app/api/webhook/kiwify/route'

const AVISO = JSON.stringify({
  webhook_event_type: 'order_approved',
  order_id: 'pedido-1',
  Customer: { email: 'comprador@exemplo.com' },
})

function assinar(corpo: string, segredo = SEGREDO) {
  return createHmac('sha1', segredo).update(corpo).digest('hex')
}

function pedido(corpo: string, opcoes: { query?: string | null; cabecalho?: string | null } = {}) {
  const url = new URL('https://lingua-kit.com.br/api/webhook/kiwify')
  if (opcoes.query) url.searchParams.set('signature', opcoes.query)
  const headers = new Headers()
  if (opcoes.cabecalho) headers.set('x-kiwify-signature', opcoes.cabecalho)
  return new NextRequest(url, { method: 'POST', body: corpo, headers })
}

beforeEach(() => {
  estado.chamadas = []
  estado.cartas = []
  process.env.KIWIFY_WEBHOOK_SECRET = SEGREDO
})

describe('webhook da Kiwify: quem não assina, não entra', () => {
  it('sem assinatura nenhuma: 401, e o banco não é tocado', async () => {
    const r = await POST(pedido(AVISO))
    expect(r.status).toBe(401)
    expect(estado.chamadas).toEqual([])
  })

  it('assinatura inventada: 401', async () => {
    const r = await POST(pedido(AVISO, { query: 'a'.repeat(40) }))
    expect(r.status).toBe(401)
    expect(estado.chamadas).toEqual([])
  })

  it('assinatura com o segredo errado: 401', async () => {
    const r = await POST(pedido(AVISO, { query: assinar(AVISO, 'outro-segredo') }))
    expect(r.status).toBe(401)
    expect(estado.chamadas).toEqual([])
  })

  it('a falsificação de verdade: assinatura boa de OUTRO corpo', async () => {
    // O ataque que importa não é mandar lixo: é pegar um aviso legítimo que
    // você recebeu e trocar o e-mail do comprador pelo seu.
    const legitimo = JSON.stringify({
      webhook_event_type: 'order_approved',
      Customer: { email: 'alguem@exemplo.com' },
    })
    const trocado = legitimo.replace('alguem@exemplo.com', 'eu@exemplo.com')
    const r = await POST(pedido(trocado, { query: assinar(legitimo) }))
    expect(r.status).toBe(401)
    expect(estado.chamadas).toEqual([])
  })

  it('assinatura do tamanho errado: 401, sem estourar', async () => {
    // `timingSafeEqual` LANÇA quando os buffers têm tamanhos diferentes, e um
    // 500 aqui faria a Kiwify reenviar o lixo por dez minutos.
    const r = await POST(pedido(AVISO, { query: 'abc' }))
    expect(r.status).toBe(401)
  })

  it('assinatura boa passa do portão, pela query e pelo cabeçalho', async () => {
    for (const onde of ['query', 'cabecalho'] as const) {
      estado.chamadas = []
      const r = await POST(pedido(AVISO, { [onde]: assinar(AVISO) }))
      expect(r.status, onde).toBe(200)
      // E chegou ao banco: é isto que separa "a trava funciona" de "o
      // endpoint recusa tudo", que também daria 401 em todos os casos acima.
      expect(estado.chamadas.length, onde).toBeGreaterThan(0)
    }
  })

  it('sem segredo configurado, recusa tudo em vez de aceitar tudo', async () => {
    delete process.env.KIWIFY_WEBHOOK_SECRET
    const r = await POST(pedido(AVISO, { query: assinar(AVISO) }))
    expect(r.status).toBe(503)
    expect(estado.chamadas).toEqual([])
  })
})
