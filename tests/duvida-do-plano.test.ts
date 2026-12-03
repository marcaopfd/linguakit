import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { motivoDoBloqueio, podeAbrir } from '@/lib/plano'
import { semComentarios } from './sem-comentarios'

const ler = (f: string) => readFileSync(join(process.cwd(), f), 'utf-8')

const GRATIS = { plan: 'free' }
const ASSINANTE = { plan: 'monthly', planStatus: 'active', renewsAt: new Date(Date.now() + 86400_000) }
const VENCIDO = { plan: 'monthly', planStatus: 'active', renewsAt: new Date(Date.now() - 86400_000) }
const PAUSADO = { plan: 'monthly', planStatus: 'paused', renewsAt: new Date(Date.now() + 86400_000) }

describe('mandar dúvida é do plano; ler a resposta não', () => {
  /**
   * É a única coisa do produto que custa tempo humano por aluno, uma a uma.
   * De graça para quem aparecer, ou vira fila que ninguém responde, ou vira
   * resposta automática — e a tela promete, com todas as letras, que quem
   * responde é uma pessoa.
   */
  it('assinante manda', () => {
    expect(podeAbrir(ASSINANTE, { tipo: 'duvida' })).toBe(true)
  })

  it('grátis, vencido e pausado não mandam', () => {
    for (const [nome, aluno] of [['grátis', GRATIS], ['vencido', VENCIDO], ['pausado', PAUSADO]] as const) {
      expect(podeAbrir(aluno, { tipo: 'duvida' }), nome).toBe(false)
    }
  })

  it('a tela sabe POR QUE está fechado, e são três motivos', () => {
    // Quem pagou seis meses e deixou acabar não pode ver a tela de quem nunca
    // pagou: ele sabe o que o plano abre, porque usou.
    expect(motivoDoBloqueio(GRATIS, { tipo: 'duvida' })).toBe('pago')
    expect(motivoDoBloqueio(VENCIDO, { tipo: 'duvida' })).toBe('vencido')
    expect(motivoDoBloqueio(PAUSADO, { tipo: 'duvida' })).toBe('pausado')
    expect(motivoDoBloqueio(ASSINANTE, { tipo: 'duvida' })).toBeNull()
  })

  it('o POST cobra o plano, e DEPOIS de saber quem é', () => {
    // Ao contrário, o 402 contaria a quem tem o link de alguém se aquela
    // pessoa assina. É o mesmo erro que o Kit de bolso tinha.
    const rota = semComentarios(ler('app/api/duvidas/route.ts'))
    expect(rota).toContain("podeAbrir(aluno, { tipo: 'duvida' })")
    // Pelas CHAMADAS, não pelos imports: lá em cima o `podeAbrir` vem antes
    // por ordem alfabética, e isso não diz nada sobre o fluxo.
    expect(rota.indexOf('podeAgirComo({')).toBeLessThan(rota.indexOf('podeAbrir(aluno'))
    expect(rota).toContain('status: 402')
  })

  it('o GET continua aberto: quem pagou por uma resposta não paga duas vezes', () => {
    const rota = semComentarios(ler('app/api/duvidas/route.ts'))
    const get = rota.slice(rota.indexOf('export async function GET'))
    expect(get).not.toContain('podeAbrir')
  })

  it('a tela troca o formulário pelo convite, e mantém as respostas à vista', () => {
    // Mandar quem deixou o plano acabar para uma tela de venda, escondendo as
    // respostas que ele pagou para receber, seria cobrar duas vezes.
    const view = ler('app/learn/[studentId]/duvidas/view.tsx')
    expect(view).toContain('ConviteParaPerguntar')
    expect(view).toContain('bloqueio ? <ConviteParaPerguntar')
    // A lista fica FORA do condicional.
    expect(view.indexOf('O que você já perguntou'))
      .toBeGreaterThan(view.indexOf('bloqueio ? <ConviteParaPerguntar'))
  })

  it('o plano anuncia o que passou a ser dele', () => {
    // Fechar algo sem pôr na lista do que o plano abre é tirar sem vender.
    expect(ler('components/Paywall.tsx')).toContain('Dúvida respondida à mão')
    expect(ler('app/learn/[studentId]/assinar/view.tsx')).toContain('dúvida respondida à mão')
  })
})
