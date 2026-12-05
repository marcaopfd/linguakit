import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { podeAbrir } from '@/lib/plano'
import { TRILHAS } from '@/lib/trilhas'
import { SIMULACOES } from '@/lib/trilhas/simulacoes'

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
 *
 * Foi exatamente o que aconteceu depois: a degustação É uma simulação no
 * módulo 1. Ela abre de propósito, por `livre` no conteúdo e pela regra em
 * lib/plano.ts — e as outras dez continuam fechadas lá, pela regra, não pela
 * posição.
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
    expect(podeAbrir(livre, { tipo: 'simulacao', livre: false })).toBe(false)
    expect(podeAbrir(assinante, { tipo: 'simulacao', livre: false })).toBe(true)
  })

  it('abre as degustações para quem não assina, e só elas', () => {
    /*
     * A mesma régua da música livre: uma conversa abre sem plano porque a
     * simulação é a parte do produto que não se explica por escrito.
     * "Conversa com personagem e placar" não quer dizer nada até alguém te
     * responder sem aceitar o primeiro preço.
     *
     * `livre` é do CONTEÚDO (a simulação diz se é a degustação) e o portão é
     * da regra. Antes eram as duas coisas juntas no acaso da posição: as seis
     * conversas estavam em módulos 2, 4 e 6, e o módulo é que cobrava.
     */
    expect(podeAbrir(livre, { tipo: 'simulacao', livre: true })).toBe(true)

    /*
     * Duas, uma por trilha, e não uma só como a auditoria pedia. O motivo é
     * medido: as DUAS trilhas têm módulo 1 grátis, e uma conversa paga dentro
     * de um módulo grátis some da tela de quem não assina — seria trabalho
     * escrito para ninguém jogar, bem onde a pessoa decide comprar. E levar a
     * conversa do banco para um módulo pago estragaria a aula: as frases dela
     * (comprovante, tarifa, prazo do cartão) são as do módulo 1 de Morar Fora.
     */
    const degustacao = SIMULACOES.filter(s => s.livre)
    expect(degustacao.map(s => s.id).sort()).toEqual(['banco-sem-comprovante', 'conexao-perdida'])
    expect(SIMULACOES.filter(s => !s.livre).length).toBe(9)
  })

  it('é de fato consultada pela página da lição, por bloco', () => {
    // O que faltava antes: a regra existia e ninguém perguntava. E agora é
    // POR BLOCO — perguntar uma vez pela lição daria a resposta errada numa
    // lição que tivesse a degustação e uma conversa paga.
    expect(codigo).toContain("tipo: 'simulacao'")
    expect(codigo).toMatch(/podeAbrir\(\s*student/)
    expect(codigo).toContain('sim.livre ?? false')
  })

  it('tira só o bloco, e não a lição inteira', () => {
    // O módulo 1 é a amostra. Barrar a aula toda por causa de um bloco
    // transformaria a amostra em propaganda de paywall.
    expect(codigo).toMatch(/blocos:\s*licao\.blocos\.filter/)
  })
})

describe('onde as simulações estão hoje', () => {
  const comSimulacao: { modulo: number; licao: string; id: string }[] = []
  for (const trilha of TRILHAS) {
    for (const modulo of trilha.modulos ?? []) {
      for (const licao of modulo.licoes ?? []) {
        for (const bloco of licao.blocos ?? []) {
          if (bloco.tipo === 'simulacao') {
            comSimulacao.push({ modulo: modulo.numero, licao: licao.id, id: bloco.simulacaoId })
          }
        }
      }
    }
  }

  it('toda conversa escrita está dentro de alguma lição', () => {
    // Uma simulação que não está em lição nenhuma é trabalho que ninguém joga.
    expect(new Set(comSimulacao.map(s => s.id))).toEqual(new Set(SIMULACOES.map(s => s.id)))
  })

  it('quem está no módulo 1 é a degustação, e quem cobra é a regra', () => {
    for (const { modulo, licao, id } of comSimulacao) {
      const sim = SIMULACOES.find(s => s.id === id)!
      const abre = podeAbrir(livre, { tipo: 'simulacao', livre: sim.livre ?? false })
      if (modulo === 1) {
        expect(sim.livre, `${licao}: conversa paga no módulo da amostra`).toBe(true)
        expect(abre, licao).toBe(true)
      } else {
        expect(abre, `${licao}: conversa aberta fora da amostra`).toBe(false)
      }
    }
  })
})
