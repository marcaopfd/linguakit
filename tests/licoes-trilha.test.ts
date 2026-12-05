import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { semComentarios } from './sem-comentarios'
import { uiStrings } from '@/lib/ui-strings'
import { TRILHAS } from '@/lib/trilhas'
import { SIMULACOES, ehMissao, estrelas, estrelasPorEstrategia, precoApos, simulacaoPorId } from '@/lib/trilhas/simulacoes'
import { TAMANHO_DO_KIT, frasesDoKit, tamanhoDoKit } from '@/lib/trilhas/kit'

const licoes = TRILHAS.flatMap(t => t.modulos.flatMap(m => m.licoes.map(l => ({ trilha: t.id, modulo: m.id, licao: l }))))

describe('as lições escritas', () => {
  it('tem pelo menos o módulo de barganha pronto', () => {
    expect(licoes.length).toBeGreaterThanOrEqual(3)
  })

  it('abre pela situação e fecha pelo resumo', () => {
    // A ordem é a mesma em toda lição porque a pessoa estuda quinze minutos
    // no ônibus e não deve ter de descobrir onde está cada vez que abre.
    for (const { licao } of licoes) {
      expect(licao.blocos[0]?.tipo, licao.id).toBe('situacao')
      expect(licao.blocos[licao.blocos.length - 1]?.tipo, licao.id).toBe('resumo')
    }
  })

  it('diz em cada lição o que o aluno vai conseguir', () => {
    for (const { licao } of licoes) {
      expect(licao.consegue, licao.id).toMatch(/^Você consegue/)
      expect(licao.minutos).toBeGreaterThan(5)
      expect(licao.minutos).toBeLessThanOrEqual(20)
    }
  })

  it('ensina de seis a dez frases por lição, com tradução', () => {
    for (const { licao } of licoes) {
      const bloco = licao.blocos.find(b => b.tipo === 'frases')
      expect(bloco, licao.id).toBeTruthy()
      if (bloco?.tipo !== 'frases') return
      expect(bloco.frases.length, licao.id).toBeGreaterThanOrEqual(6)
      expect(bloco.frases.length, licao.id).toBeLessThanOrEqual(10)
      for (const f of bloco.frases) {
        expect(f.en.trim(), licao.id).not.toBe('')
        expect(f.pt.trim(), licao.id).not.toBe('')
      }
    }
  })

  it('avisa das armadilhas que o brasileiro cai', () => {
    const todas = licoes.flatMap(({ licao }) =>
      licao.blocos.flatMap(b => (b.tipo === 'frases' ? b.frases : [])))
    const comArmadilha = todas.filter(f => f.armadilha)
    expect(comArmadilha.length).toBeGreaterThanOrEqual(5)
  })

  it('não repete a chave de nenhum exercício dentro do módulo', () => {
    for (const t of TRILHAS) {
      for (const m of t.modulos) {
        const chaves = m.licoes.flatMap(l =>
          l.blocos.flatMap(b => (b.tipo === 'pratica' ? b.itens.map(i => i.key) : [])))
        expect(new Set(chaves).size, m.id).toBe(chaves.length)
      }
    }
  })

  it('dá a cada exercício uma resposta e um jeito de responder', () => {
    for (const { licao } of licoes) {
      for (const b of licao.blocos) {
        if (b.tipo !== 'pratica') continue
        for (const item of b.itens) {
          expect(item.expected.trim(), item.key).not.toBe('')
          if (item.options) {
            expect(item.answerIndex, item.key).toBeGreaterThanOrEqual(0)
            expect(item.answerIndex!, item.key).toBeLessThan(item.options.length)
            expect(item.options[item.answerIndex!], item.key).toBe(item.expected)
          } else {
            expect(['order', 'pares'].includes(item.kind ?? '') || item.compare === 'loose', item.key).toBe(true)
          }
        }
      }
    }
  })

  it('aponta cada simulação para uma que existe', () => {
    for (const { licao } of licoes) {
      for (const b of licao.blocos) {
        if (b.tipo === 'simulacao') expect(simulacaoPorId(b.simulacaoId), b.simulacaoId).toBeTruthy()
      }
    }
  })
})

describe('a simulação da barganha', () => {
  const sim = SIMULACOES[0]

  it('nunca vende abaixo do preço mínimo do vendedor', () => {
    // Jogando perfeito em todos os turnos, o preço para no mínimo e não passa.
    const melhores = sim.turnos.map(t => Math.max(...t.opcoes.map(o => o.corta)))
    expect(precoApos(sim, melhores)).toBe(sim.precoMinimo)

    // E com cortes absurdos também não.
    expect(precoApos(sim, [9999])).toBe(sim.precoMinimo)
  })

  it('deixa a meta ao alcance de quem joga bem, e fora de quem não joga', () => {
    const melhores = sim.turnos.map(t => Math.max(...t.opcoes.map(o => o.corta)))
    const piores = sim.turnos.map(t => Math.min(...t.opcoes.map(o => o.corta)))
    expect(precoApos(sim, melhores)).toBeLessThanOrEqual(sim.meta)
    expect(precoApos(sim, piores)).toBeGreaterThan(sim.meta)
  })

  it('dá três estrelas só a quem chega no fundo', () => {
    expect(estrelas(sim, sim.precoMinimo)).toBe(3)
    expect(estrelas(sim, sim.meta)).toBe(2)
    expect(estrelas(sim, sim.precoInicial)).toBe(1)
  })

  it('oferece três saídas por turno, e todas têm resposta', () => {
    for (const turno of sim.turnos) {
      expect(turno.opcoes.length).toBe(3)
      for (const o of turno.opcoes) {
        expect(o.resposta.trim(), o.en).not.toBe('')
        expect(o.respostaPt.trim(), o.en).not.toBe('')
        expect(o.pt.trim(), o.en).not.toBe('')
      }
    }
  })

  it('mostra o jeito melhor de dizer toda frase que não funcionou', () => {
    // Uma escolha que não corta nada e não fecha o negócio foi uma frase
    // fraca: a tela do fim precisa ter o que pôr no lugar dela.
    for (const turno of sim.turnos) {
      for (const o of turno.opcoes) {
        if (o.corta === 0 && !o.fecha && !o.saiEmbora) {
          expect(o.melhor, o.en).toBeTruthy()
        }
      }
    }
  })

  it('premia quem vai embora: ele chama de volta com o melhor preço', () => {
    const saida = sim.turnos.flatMap(t => t.opcoes).find(o => o.saiEmbora)
    expect(saida).toBeTruthy()
    expect(saida!.estrategia).toMatch(/embora/i)
  })
})

describe('a Trilha Morar e Trabalhar Fora, inteira', () => {
  const morar = TRILHAS.find(t => t.id === 'morar-fora')!

  it('tem os dez módulos escritos, nenhum vazio', () => {
    expect(morar.modulos).toHaveLength(10)
    for (const m of morar.modulos) {
      expect(m.licoes.length, `${m.id} sem lição`).toBeGreaterThanOrEqual(2)
    }
  })

  it('dá a cada módulo pelo menos vinte minutos de aula', () => {
    for (const m of morar.modulos) {
      const minutos = m.licoes.reduce((n, l) => n + l.minutos, 0)
      expect(minutos, m.id).toBeGreaterThanOrEqual(20)
    }
  })

  it('não repete a chave de exercício entre as duas trilhas', () => {
    // As chaves endereçam a tentativa no banco: repetir uma entre trilhas
    // misturaria o erro de uma pessoa na lição errada.
    const todas = TRILHAS.flatMap(t => t.modulos.flatMap(m =>
      m.licoes.flatMap(l => l.blocos.flatMap(b => (b.tipo === 'pratica' ? b.itens.map(i => i.key) : [])))))
    expect(new Set(todas).size, `${todas.length} chaves`).toBe(todas.length)
  })

  it('põe uma conversa onde há alguém do outro lado da mesa', () => {
    // Eram duas — aluguel e entrevista. As três novas são os balcões que
    // custam a primeira semana de quem chega: o banco que pede comprovante,
    // o gerente que pagou horas a menos e o clínico ao telefone.
    const comSimulacao = morar.modulos.filter(m =>
      m.licoes.some(l => l.blocos.some(b => b.tipo === 'simulacao')))
    expect(comSimulacao.map(m => m.id).sort())
      .toEqual(['morar-1', 'morar-2', 'morar-4', 'morar-5', 'morar-9'])
  })
})

describe('a Trilha Viagem, inteira', () => {
  const viagem = TRILHAS.find(t => t.id === 'viagem')!

  it('tem os oito módulos escritos, nenhum vazio', () => {
    expect(viagem.modulos).toHaveLength(8)
    for (const m of viagem.modulos) {
      expect(m.licoes.length, `${m.id} sem lição`).toBeGreaterThanOrEqual(2)
    }
  })

  it('dá a cada módulo pelo menos vinte minutos de aula', () => {
    for (const m of viagem.modulos) {
      const minutos = m.licoes.reduce((n, l) => n + l.minutos, 0)
      expect(minutos, m.id).toBeGreaterThanOrEqual(20)
    }
  })

  it('põe uma simulação nos módulos em que há alguém do outro lado', () => {
    // Táxi, hotel, restaurante e barganha: quatro conversas em que a outra
    // pessoa quer algo diferente do que o aluno quer.
    const comSimulacao = viagem.modulos.filter(m =>
      m.licoes.some(l => l.blocos.some(b => b.tipo === 'simulacao')))
    // `viagem-1` é o módulo da amostra, e a conversa que mora nele é a
    // degustação: a única que abre sem plano. Ver `livre` em lib/plano.ts.
    expect(comSimulacao.map(m => m.id).sort())
      .toEqual(['viagem-1', 'viagem-2', 'viagem-3', 'viagem-4', 'viagem-6'])
  })

  it('não repete a mesma frase em dois módulos', () => {
    // Uma frase repetida é uma lição a menos: o aluno já sabe aquilo.
    const vistas = new Map<string, string>()
    for (const m of viagem.modulos) {
      for (const l of m.licoes) {
        for (const b of l.blocos) {
          if (b.tipo !== 'frases') continue
          for (const f of b.frases) {
            const chave = f.en.toLowerCase().replace(/[^a-z ]/g, '').trim()
            const antes = vistas.get(chave)
            // "Keep the change" cabe no táxi e na conta do restaurante.
            if (antes && antes !== m.id) {
              expect(['keep the change'], `"${f.en}" repete em ${antes} e ${m.id}`).toContain(chave)
            }
            vistas.set(chave, m.id)
          }
        }
      }
    }
  })
})

describe('todas as simulações', () => {
  const porPreco = SIMULACOES.filter(s => !ehMissao(s))
  const porMissao = SIMULACOES.filter(ehMissao)

  it('mede cada conversa pelo que ela tem na mesa', () => {
    // Barganha e aluguel têm um número; entrevista de cozinha não tem, e
    // forçar um preço ali seria inventar um placar que a conversa não tem.
    expect(porPreco.length).toBeGreaterThanOrEqual(6)
    expect(porMissao.map(s => s.id).sort()).toEqual([
      'banco-sem-comprovante', 'clinico-ao-telefone', 'conexao-perdida',
      'entrevista-cozinha', 'holerite-com-horas-a-menos',
    ])
    for (const s of porMissao) {
      expect(s.precisaDe, s.id).toBeGreaterThan(0)
      // Sem número na mesa, os campos de preço ficam zerados — e não com um
      // valor inventado que a tela mostraria.
      expect([s.precoInicial, s.precoMinimo, s.meta], s.id).toEqual([0, 0, 0])
      expect(s.moeda, s.id).toBe('')
    }
  })

  it('dá três estrelas na missão só a quem faz as jogadas que ela pede', () => {
    for (const s of porMissao) {
      expect(estrelasPorEstrategia(s, s.precisaDe!), s.id).toBe(3)
      expect(estrelasPorEstrategia(s, 0), s.id).toBe(1)
    }
  })

  it('nunca dá três estrelas a quem joga mal', () => {
    // A folga da terceira estrela era fixa em 20, maior do que a negociação
    // inteira do restaurante: jogando mal, três estrelas.
    for (const sim of porPreco) {
      const pior = sim.turnos.map(t => Math.min(...t.opcoes.map(o => o.corta)))
      expect(estrelas(sim, precoApos(sim, pior)), sim.id).toBe(1)
    }
  })

  it('dá três estrelas a quem joga tudo certo', () => {
    for (const sim of porPreco) {
      const melhor = sim.turnos.map(t => Math.max(...t.opcoes.map(o => o.corta)))
      expect(estrelas(sim, precoApos(sim, melhor)), sim.id).toBe(3)
    }
  })

  it('deixa a meta alcançável e o mínimo abaixo dela', () => {
    for (const sim of porPreco) {
      expect(sim.precoMinimo, sim.id).toBeLessThanOrEqual(sim.meta)
      expect(sim.meta, sim.id).toBeLessThan(sim.precoInicial)
      const melhor = sim.turnos.map(t => Math.max(...t.opcoes.map(o => o.corta)))
      expect(precoApos(sim, melhor), sim.id).toBeLessThanOrEqual(sim.meta)
    }
  })

  it('tem personagem, papel e missão em português', () => {
    for (const sim of SIMULACOES) {
      expect(sim.personagem.trim(), sim.id).not.toBe('')
      expect(sim.papel.trim(), sim.id).not.toBe('')
      expect(sim.missao.length, sim.id).toBeGreaterThan(30)
    }
  })
})

describe('o Kit de bolso', () => {
  const viagem = TRILHAS.find(t => t.id === 'viagem')!

  it('cabe no bolso: não passa de cinquenta frases', () => {
    // Uma lista de cento e trinta frases não se consulta na fila da imigração.
    expect(tamanhoDoKit(viagem)).toBeLessThanOrEqual(TAMANHO_DO_KIT)
    expect(tamanhoDoKit(viagem)).toBeGreaterThanOrEqual(40)
  })

  it('leva primeiro as frases que se erram sob pressão', () => {
    // Toda frase com armadilha entra: é o motivo de o kit existir.
    const noKit = new Set(frasesDoKit(viagem).flatMap(g => g.frases.map(f => f.en)))
    const comArmadilha = viagem.modulos.flatMap(m =>
      m.licoes.flatMap(l => l.blocos.flatMap(b => (b.tipo === 'frases' ? b.frases : []))))
      .filter(f => f.armadilha)

    for (const f of comArmadilha) expect(noKit.has(f.en), f.en).toBe(true)
  })

  it('não repete frase', () => {
    const todas = frasesDoKit(viagem).flatMap(g => g.frases.map(f => f.en.toLowerCase()))
    expect(new Set(todas).size).toBe(todas.length)
  })

  it('segue a ordem da viagem, do aeroporto à polícia', () => {
    const grupos = frasesDoKit(viagem).map(g => g.modulo)
    const ordemDosModulos = viagem.modulos.map(m => m.nome).filter(n => grupos.includes(n))
    expect(grupos).toEqual(ordemDosModulos)
  })

  it('existe também para o Morar Fora, que já tem frases', () => {
    const morar = TRILHAS.find(t => t.id === 'morar-fora')!
    expect(tamanhoDoKit(morar)).toBeGreaterThan(20)
  })

  it('não inventa kit para trilha sem conteúdo', () => {
    const online = TRILHAS.find(t => t.id === 'online')!
    expect(tamanhoDoKit(online)).toBe(0)
  })
})

/**
 * Dizer de volta, na lição da trilha.
 *
 * A frase da trilha existe para ser DITA num balcão. Ninguém descobre que
 * fala "I want discount" em vez de "Could you do a better price?" lendo em
 * silêncio — descobre ouvindo a própria voz ao lado da do aparelho.
 */
describe('o botão de gravar na lição da trilha', () => {
  const tela = semComentarios(readFileSync('app/learn/[studentId]/trilha/[trilha]/[modulo]/[licao]/view.tsx', 'utf8'))

  it('fica ao lado do de ouvir, no cartão da frase', () => {
    const cartao = tela.slice(tela.indexOf('<SpeakButton text={f.en}'), tela.indexOf('<SpeakButton text={f.en}') + 500)
    expect(cartao).toContain('<RecordButton')
    expect(cartao.indexOf('<SpeakButton')).toBeLessThan(cartao.indexOf('<RecordButton'))
  })

  it('não depende do plano', () => {
    /*
     * A auditoria pedia o botão "para assinantes". Medido antes de decidir: no
     * curso A1–C2, que é de graça inteiro, ele já aparece para todo mundo —
     * `canRecord` em components/LessonPageView.tsx é capacidade do APARELHO.
     * Fechá-lo aqui faria o módulo 1 da trilha, que é a AMOSTRA de um produto
     * pago, ter menos do que a parte gratuita do mesmo app.
     *
     * E não há custo a proteger: a gravação nunca sai do navegador, então o
     * microfone não é conta que alguém paga. O que o plano fecha nas trilhas
     * é o conteúdo, e isso continua fechado.
     */
    const bloco = tela.slice(tela.indexOf('function Frases('), tela.indexOf('function CenaDaLicao('))
    expect(bloco).toContain('<RecordButton')
    expect(bloco).not.toMatch(/assinante|podeAbrir|plan\b/)
  })

  it('o aparelho decide, e decide depois do primeiro render', () => {
    // `recordingSupported` lê `MediaRecorder`, que não existe no servidor:
    // chamá-lo direto no corpo faria o HTML pronto diferir do primeiro render
    // do cliente.
    expect(tela).toContain('const [podeGravar, setPodeGravar] = useState(false)')
    expect(tela).toContain('useEffect(() => { setPodeGravar(recordingSupported()) }, [])')
  })

  it('avisa que a gravação não sai do aparelho, antes de pedir o microfone', () => {
    const bloco = tela.slice(tela.indexOf('function Frases('), tela.indexOf('function CenaDaLicao('))
    expect(bloco).toContain('{t.recordingStaysHere}')
    expect(bloco.indexOf('{t.recordingStaysHere}')).toBeLessThan(bloco.indexOf('<RecordButton'))
    for (const lang of ['pt-BR', 'en-US']) {
      expect(uiStrings(lang).recordingStaysHere, lang).toMatch(/nunca é enviada|never uploaded/)
    }
  })

  it('a recusa do microfone aparece na tela, e não só no console', () => {
    const bloco = tela.slice(tela.indexOf('function Frases('), tela.indexOf('function CenaDaLicao('))
    expect(bloco).toContain('onError={setMicError}')
    expect(bloco).toContain('{micError}')
  })
})
