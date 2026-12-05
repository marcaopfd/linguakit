import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { SIMULACOES } from '@/lib/trilhas/simulacoes'
import { ehMissao, precoApos } from '@/lib/trilhas/simulacoes-regras'
import { giroPorChave } from '@/lib/girar'
import { semComentarios } from './sem-comentarios'

const tela = semComentarios(
  readFileSync(join(process.cwd(), 'app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/simulador.tsx'), 'utf-8'),
)

describe('o personagem responde', () => {
  /**
   * O maior defeito do produto PAGO, e ele era invisível no código: `escolher`
   * passava direto para o turno seguinte, então `resposta` e `respostaPt` — a
   * reação escrita à mão para cada opção de cada turno — nunca chegavam à
   * tela. O aluno escolhia uma frase em inglês e o vendedor não dizia nada.
   */
  it('toda opção tem reação escrita nas duas línguas', () => {
    const ruins: string[] = []
    for (const s of SIMULACOES) {
      s.turnos.forEach((t, i) => t.opcoes.forEach((o, j) => {
        if (!o.resposta?.trim()) ruins.push(`${s.id}/t${i}/o${j}: sem resposta`)
        if (!o.respostaPt?.trim()) ruins.push(`${s.id}/t${i}/o${j}: sem respostaPt`)
      }))
    }
    expect(ruins).toEqual([])
  })

  it('a tela mostra a reação, com botão de ouvir', () => {
    // É a única fala da conversa que responde ao que o ALUNO escolheu dizer,
    // e ouvi-la é metade do exercício.
    expect(tela).toContain('opcao.resposta')
    expect(tela).toContain('opcao.respostaPt')
    expect(tela).toContain('EleResponde')
  })

  it('a escolha não pula mais direto para o turno seguinte', () => {
    // `escolher` só marca a reação; quem avança é o "Continuar".
    const escolher = tela.slice(tela.indexOf('function escolher'), tela.indexOf('function seguirDaReacao'))
    expect(escolher).toContain('setReagindo(o)')
    expect(escolher).not.toContain('setTurno')
  })

  it('sair andando também mostra ele chamando de volta', () => {
    /**
     * É a jogada mais forte do jogo — ele chama a pessoa de volta com o preço
     * mínimo. Antes ela encerrava na hora, e o aluno via o preço despencar na
     * tela final sem entender por quê.
     */
    const seguir = tela.slice(tela.indexOf('function seguirDaReacao'))
    expect(seguir.slice(0, 400)).toContain('o.saiEmbora')
    expect(tela).toContain("reagindo.saiEmbora ? 'Voltar e fechar'")
  })
})

describe('o preço que ele diz é o preço que está na mesa', () => {
  /**
   * As falas traziam o número escrito à mão — "Look, 610, very last" —, e
   * aquele 610 era verdade num caminho só. Medido antes de corrigir: cinco
   * falas estavam erradas em TODOS os caminhos possíveis (o hotel chegava a
   * dizer 120 quando o preço nunca podia ser 120), e as demais acertavam
   * apenas na sequência principal.
   */
  it('nenhuma fala tem preço escrito à mão', () => {
    /*
     * Só nas conversas de PREÇO, e aí está a diferença que faltava quando as
     * de missão entraram.
     *
     * O defeito que este teste pega é um número que ENVELHECE: a fala diz
     * "610" e o preço na mesa é outro, porque o aluno jogou por outro
     * caminho. Numa conversa de missão não há preço nenhum, nada é
     * substituído, e os números que aparecem são do mundo — o 999 da
     * emergência, o portão 22 do aeroporto. Proibi-los ali não protegeria
     * nada e obrigaria a escrever "gate twenty-two", que ninguém fala.
     */
    const ruins: string[] = []
    for (const s of SIMULACOES.filter(sim => !ehMissao(sim))) {
      for (const t of s.turnos) {
        for (const o of t.opcoes) {
          for (const texto of [o.resposta, o.respostaPt]) {
            // "Room 402" não é preço: por isso o marcador é explícito, em vez
            // de trocar qualquer número que apareça na frase.
            const semQuarto = texto.replace(/\b(Room|Quarto) \d+/g, '')
            const nums = semQuarto.match(/\b\d{2,4}\b/g)
            if (nums) ruins.push(`${s.id}: «${texto}» traz ${nums.join(', ')}`)
          }
        }
      }
    }
    expect(ruins).toEqual([])
  })

  it('a tela põe o preço de verdade no lugar do marcador', () => {
    expect(tela).toContain('function comPreco')
    expect(tela).toContain('{preco}')
  })

  it('cada balão guarda o preço daquele momento, não o de agora', () => {
    // Um balão lá de cima tem de continuar dizendo o número que foi dito
    // naquela hora.
    expect(tela).toContain('escolhidas.slice(0, i + 1)')
  })

  it('o marcador é usado onde havia número', () => {
    const comMarcador = SIMULACOES.flatMap(s => s.turnos.flatMap(t => t.opcoes))
      .filter(o => o.resposta.includes('{preco}')).length
    expect(comMarcador).toBeGreaterThanOrEqual(12)
  })
})

describe('a melhor jogada não fica sempre no primeiro botão', () => {
  /**
   * Medido antes: em 15 dos 19 turnos a melhor jogada era o primeiro botão.
   * Quem tocasse sempre no primeiro fechava pelo melhor preço sem ler inglês
   * nenhum — e a conversa, que é o produto pago, virava um botão.
   */
  it('a tela gira as opções', () => {
    expect(tela).toContain('girar(t.opcoes, giroPorChave(t.fala, t.opcoes.length))')
  })

  it('depois do giro, a melhor jogada se espalha', () => {
    let noPrimeiro = 0
    let turnos = 0
    for (const s of SIMULACOES) {
      for (const t of s.turnos) {
        const cortes = t.opcoes.map(o => o.corta)
        const melhor = Math.max(...cortes)
        if (melhor <= 0) continue
        turnos++
        const passo = giroPorChave(t.fala, t.opcoes.length) % t.opcoes.length
        if (cortes[passo % t.opcoes.length] === melhor) noPrimeiro++
      }
    }
    // Com três opções, o acaso põe a melhor no primeiro botão em um terço dos
    // turnos. O que não pode voltar é a quase-totalidade de antes.
    expect(turnos).toBeGreaterThan(8)
    expect(noPrimeiro / turnos).toBeLessThan(0.6)
  })

  /*
   * E nas MISSÕES, onde não há preço para cortar.
   *
   * A asserção acima mede `corta`, e missão não corta preço nenhum: ela
   * pulava os quinze turnos das cinco conversas de missão: entrevista,
   * banco, holerite, clínica e conexão perdida. Quase metade do catálogo
   * sem o guarda que existe exatamente para isto.
   *
   * E o que estava lá embaixo, medido: a opção estratégica é a PRIMEIRA
   * ESCRITA em 15 dos 15 turnos. Eu escrevi todas assim, uma atrás da
   * outra, sem perceber. O produto está certo hoje só porque a tela gira:
   * depois do giro ela cai no primeiro botão em 4 dos 15 — o terço que o
   * acaso daria com três opções.
   *
   * Ou seja: o conteúdo está no pior caso possível e o mecanismo salva. Se
   * alguém tirar o giro, ou reescrever a fala de um turno (a fala é a chave
   * do giro), as missões voltam a ser "toque sempre no primeiro" — e aí
   * pior que as de preço jamais foram, porque lá eram 15 de 19 e aqui são
   * 15 de 15.
   */
  it('nas missões, a jogada estratégica também se espalha', () => {
    let noPrimeiro = 0
    let turnos = 0
    const semEstrategia: string[] = []

    for (const s of SIMULACOES.filter(ehMissao)) {
      s.turnos.forEach((t, i) => {
        const escrita = t.opcoes.findIndex(o => !!o.estrategia?.trim())
        // Sem isto, um turno que perdesse a opção estratégica sairia da
        // conta em silêncio e a média continuaria verde — a mesma armadilha
        // do `indexOf` que devolve -1.
        if (escrita < 0) {
          semEstrategia.push(`${s.id}/t${i}`)
          return
        }
        turnos++
        const passo = giroPorChave(t.fala, t.opcoes.length) % t.opcoes.length
        const naTela = (escrita - passo + t.opcoes.length) % t.opcoes.length
        if (naTela === 0) noPrimeiro++
      })
    }

    // Toda missão se joga escolhendo a estratégia: um turno sem ela é um
    // turno em que o aluno não tem o que acertar.
    expect(semEstrategia).toEqual([])
    expect(turnos).toBeGreaterThan(12)
    expect(noPrimeiro / turnos).toBeLessThan(0.6)
  })

  it('o giro é estável: a mesma conversa gira sempre igual', () => {
    // Quem refaz a conversa reencontra a tela que conhece, em vez de um
    // baralho novo.
    for (const s of SIMULACOES) {
      for (const t of s.turnos) {
        expect(giroPorChave(t.fala, t.opcoes.length)).toBe(giroPorChave(t.fala, t.opcoes.length))
      }
    }
  })
})

describe('a conversa fecha com ela mesma', () => {
  it('a missão e a meta falam o mesmo número', () => {
    // "Feche por no máximo 780" com `meta: 790` é o jogo dizendo uma coisa e
    // medindo outra.
    const ruins: string[] = []
    for (const s of SIMULACOES) {
      if (s.placar === 'missao') continue
      const naMissao = s.missao.match(/\b\d{2,4}\b/g)?.map(Number) ?? []
      if (naMissao.length && !naMissao.includes(s.meta)) {
        ruins.push(`${s.id}: missão fala em ${naMissao.join('/')} e meta é ${s.meta}`)
      }
    }
    expect(ruins).toEqual([])
  })

  it('a meta é alcançável, e não de graça', () => {
    // Impossível é frustração; automática é um jogo sem jogo.
    for (const s of SIMULACOES) {
      if (s.placar === 'missao') continue
      const melhorCaso = s.turnos.reduce((p, t) => p - Math.max(...t.opcoes.map(o => o.corta)), s.precoInicial)
      expect(Math.max(melhorCaso, s.precoMinimo), `${s.id} alcançável`).toBeLessThanOrEqual(s.meta)
      expect(precoApos(s, []), `${s.id} não de graça`).toBeGreaterThan(s.meta)
    }
  })
})
