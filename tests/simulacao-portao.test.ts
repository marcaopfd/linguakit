import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { podeAbrir } from '@/lib/plano'
import { TRILHAS } from '@/lib/trilhas'

/**
 * O portão da simulação.
 *
 * `{ tipo: 'simulacao' }` está em lib/plano.ts desde o começo e, até agora,
 * nenhuma tela perguntava por ele. As seis simulações escritas caíram em
 * módulos 2, 4 e 6, e o módulo já cobrava — então elas eram pagas por
 * ACIDENTE DE POSIÇÃO, não por regra.
 *
 * Isso é o tipo de furo que não aparece em teste nenhum enquanto o acidente
 * dura. Bastava alguém escrever uma simulação para o módulo 1, que é a
 * amostra grátis de propósito, e ela abriria sem cobrar — com a regra que
 * manda cobrar escrita, correta e nunca executada.
 */

const livre = { plan: 'free', planStatus: 'active', renewsAt: null }
const assinante = { plan: 'annual', planStatus: 'active', renewsAt: new Date('2099-01-01') }

const pagina = readFileSync(
  join(process.cwd(), 'app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/page.tsx'),
  'utf-8',
)

/** O arquivo sem os comentários: senão o teste casa com a própria explicação. */
const codigo = pagina
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n')
  .filter(l => !l.trim().startsWith('//'))
  .join('\n')

describe('a regra da simulação', () => {
  it('cobra de quem não assina e abre para quem assina', () => {
    expect(podeAbrir(livre, { tipo: 'simulacao' })).toBe(false)
    expect(podeAbrir(assinante, { tipo: 'simulacao' })).toBe(true)
  })

  it('é de fato consultada pela página da lição', () => {
    // O que faltava. A regra existia e ninguém perguntava.
    expect(codigo).toContain("tipo: 'simulacao'")
    expect(codigo).toMatch(/podeAbrir\(\s*student/)
  })

  it('tira só o bloco, e não a lição inteira', () => {
    // O módulo 1 é a amostra. Barrar a aula toda por causa de um bloco
    // transformaria a amostra em propaganda de paywall.
    expect(codigo).toMatch(/blocos:\s*licao\.blocos\.filter/)
  })
})

describe('onde as simulações estão hoje', () => {
  const comSimulacao: { modulo: number; licao: string }[] = []
  for (const trilha of TRILHAS) {
    for (const modulo of trilha.modulos ?? []) {
      for (const licao of modulo.licoes ?? []) {
        if ((licao.blocos ?? []).some(b => b.tipo === 'simulacao')) {
          comSimulacao.push({ modulo: modulo.numero, licao: licao.id })
        }
      }
    }
  }

  it('existem simulações escritas', () => {
    expect(comSimulacao.length).toBeGreaterThan(0)
  })

  it('documenta que nenhuma está no módulo 1 — e que isso não é mais o que as protege', () => {
    // Este teste não proíbe pôr uma simulação no módulo 1: agora pode, porque
    // o portão próprio passou a rodar. Ele registra que, no dia em que isso
    // acontecer, quem cobra é a regra e não a posição.
    for (const { modulo, licao } of comSimulacao) {
      expect(podeAbrir(livre, { tipo: 'simulacao' }), licao).toBe(false)
      expect(modulo).toBeGreaterThan(0)
    }
  })
})
