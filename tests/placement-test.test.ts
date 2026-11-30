import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import {
  NIVEIS, QUESTOES_POR_SECAO, SECTIONS_EN, SECTIONS_PT, TOTAL_DE_QUESTOES,
  ACERTOS_PARA_O_NIVEL, MINIMO_GERAL, NOME_DO_NIVEL, calculateResult, lerRespostas, opcoesNaTela, revisar,
  type Nivel, type Secao,
} from '@/lib/placement-test'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'

/**
 * O teste de nivelamento tem que nivelar.
 *
 * Os defeitos que isto guarda são todos reais, encontrados fazendo o teste:
 *
 * - "Hi! My name is Tom. I am 25 years old." com as opções 20/25/28/30.
 *   Acertava quem nunca viu inglês: era casar o número com o número.
 * - "I hope he ___" aceitando "comes" e "will come". As duas estão certas, e
 *   o teste reprovava quem acertou.
 * - "Todas as anteriores estão corretas" e "B e C estão corretos". Quem sabe
 *   a matéria fica em dúvida sobre o que a pergunta quer.
 * - "Ubiquitous" numa seção pintada com a cor do A1. Palavra rara não é
 *   nível alto: é palavra rara.
 * - O C1 com uma única questão no teste todo (um chute promovia a pessoa) e
 *   o C2 com nenhuma, enquanto a tela de abertura prometia "de A1 a C2".
 * - Itens cobrando matéria de OUTRO nível: o C1 de gramática do inglês era
 *   inversão ("No sooner had I arrived"), que o curso ensina no B2; o B1 do
 *   português cobrava "há três anos", que ele ensina no A2.
 */

const BANCOS: [string, readonly Secao[]][] = [['pt', SECTIONS_PT], ['en', SECTIONS_EN]]

/** Os dois bancos ao lado do currículo do curso que cada um nivela. */
const CURSOS: [string, readonly Secao[], typeof MODULES][] = [
  ['pt', SECTIONS_PT, MODULES],
  ['en', SECTIONS_EN, EN_MODULES],
]

/** Título da unidade → índice do nível em que o curso a ensina. */
function unidadesPorNivel(modulos: typeof MODULES) {
  const mapa = new Map<string, number>()
  modulos.forEach(mod => {
    const nivel = NIVEIS.indexOf(mod.label as Nivel)
    mod.units.forEach(u => {
      const visto = mapa.get(u.title)
      if (visto === undefined || nivel < visto) mapa.set(u.title, nivel)
    })
  })
  return mapa
}

describe('a forma do teste', () => {
  it('tem as duas provas com o mesmo tamanho e as mesmas seções', () => {
    expect(SECTIONS_PT.length).toBe(SECTIONS_EN.length)
    expect(SECTIONS_EN.map(s => s.id)).toEqual(SECTIONS_PT.map(s => s.id))
    expect(TOTAL_DE_QUESTOES).toBe(SECTIONS_PT.length * QUESTOES_POR_SECAO)
  })

  it('dá a cada seção uma questão de cada nível, do A1 ao C2', () => {
    // É isto que faz a escada do resultado medir: cinco itens por nível.
    for (const [curso, secoes] of BANCOS) {
      for (const sec of secoes) {
        expect(sec.questions.map(q => q.level), `${curso}/${sec.id}`).toEqual([...NIVEIS])
      }
    }
  })

  it('mede cada nível com cinco questões, o C2 incluído', () => {
    // O C1 tinha uma questão só e o C2 não tinha nenhuma, então o C2 era
    // inalcançável — e a tela de abertura prometia chegar lá.
    for (const [curso, secoes] of BANCOS) {
      for (const nivel of NIVEIS) {
        const quantas = secoes.flatMap(s => s.questions).filter(q => q.level === nivel).length
        expect(quantas, `${curso}/${nivel}`).toBe(secoes.length)
        expect(quantas, `${curso}/${nivel}`).toBeGreaterThanOrEqual(5)
      }
    }
  })
})

describe('cada questão', () => {
  const todas = BANCOS.flatMap(([curso, secoes]) =>
    secoes.flatMap(sec => sec.questions.map(q => ({ curso, sec: sec.id, q }))))

  it('aponta para uma opção que existe', () => {
    for (const { curso, sec, q } of todas) {
      expect(Number.isInteger(q.ans), `${curso}/${sec}: ${q.text}`).toBe(true)
      expect(q.ans, `${curso}/${sec}: ${q.text}`).toBeGreaterThanOrEqual(0)
      expect(q.ans, `${curso}/${sec}: ${q.text}`).toBeLessThan(q.opts.length)
    }
  })

  it('oferece quatro opções, todas diferentes entre si', () => {
    for (const { curso, sec, q } of todas) {
      expect(q.opts.length, `${curso}/${sec}: ${q.text}`).toBe(4)
      const limpas = q.opts.map(o => o.trim().toLowerCase())
      expect(new Set(limpas).size, `${curso}/${sec}: ${q.text}`).toBe(4)
      for (const opt of q.opts) expect(opt.trim().length, `${curso}/${sec}`).toBeGreaterThan(0)
    }
  })

  it('não manda somar respostas: uma só é a certa', () => {
    // "Todas as anteriores estão corretas" e "B e C estão corretos" medem a
    // leitura da pergunta, não a língua.
    const combinadoras = [
      /todas as anteriores/i, /all of the above/i, /none of the above/i,
      /nenhuma das anteriores/i, /\bb e c\b/i, /\ba e b\b/i, /\bb and c\b/i,
      /est[ãa]o corretas?/i, /are correct\b/i,
    ]
    for (const { curso, sec, q } of todas) {
      for (const opt of q.opts) {
        for (const padrao of combinadoras) {
          expect(padrao.test(opt), `${curso}/${sec}: "${opt}"`).toBe(false)
        }
      }
    }
  })

  it('não se resolve casando um número do enunciado com a opção', () => {
    // O item da idade: "I am 25 years old" e as opções 20/25/28/30. O número
    // certo estava escrito no texto, em algarismo, e as opções também.
    for (const { curso, sec, q } of todas) {
      const sóNúmeros = q.opts.every(o => /^\d+$/.test(o.trim()))
      if (!sóNúmeros) continue
      const certa = q.opts[q.ans].trim()
      expect(
        q.text.includes(certa),
        `${curso}/${sec}: a resposta "${certa}" está em algarismo no enunciado`,
      ).toBe(false)
    }
  })

  it('não traz as duas respostas que eu já errei', () => {
    const banidas = [/ubiquitous/i, /onipresente/i]
    for (const { curso, sec, q } of todas) {
      const inteira = [q.text, ...q.opts].join(' | ')
      for (const padrao of banidas) {
        expect(padrao.test(inteira), `${curso}/${sec}: ${q.text}`).toBe(false)
      }
    }
    // "I hope he ___" com "comes" e "will come" juntas na mesma questão.
    for (const { curso, sec, q } of todas) {
      const opcoes = q.opts.map(o => o.trim().toLowerCase())
      const ambiguo = opcoes.includes('comes') && opcoes.includes('will come')
      expect(ambiguo, `${curso}/${sec}: ${q.text}`).toBe(false)
    }
  })
})

describe('cada questão sai do curso', () => {
  /**
   * A regra que impede o teste de voltar a ser um quiz de curiosidades.
   *
   * Cada item nomeia em `ensina` a unidade que ensina aquilo. Aqui esse nome
   * é procurado no currículo DE VERDADE — lib/curriculum.ts e
   * lib/curriculum-en.ts —, e não numa lista paralela que podia envelhecer
   * sozinha. Se uma unidade for renomeada ou sair do curso, isto quebra.
   */
  it('aponta uma unidade que existe no currículo daquele curso', () => {
    for (const [curso, secoes, modulos] of CURSOS) {
      const unidades = unidadesPorNivel(modulos)
      for (const sec of secoes) {
        for (const q of sec.questions) {
          expect(
            unidades.has(q.ensina),
            `${curso}/${sec.id}/${q.level}: "${q.ensina}" não é uma unidade do curso`,
          ).toBe(true)
        }
      }
    }
  })

  it('nunca cobra matéria de um nível acima do item', () => {
    // Era isto que fazia uma questão parecer impossível: pedir no A2 o que o
    // curso só mostra no C1. Abaixo pode — uma palavra do A1 continua valendo
    // num item de B2 —, acima não.
    for (const [curso, secoes, modulos] of CURSOS) {
      const unidades = unidadesPorNivel(modulos)
      for (const sec of secoes) {
        for (const q of sec.questions) {
          const ensinadoEm = unidades.get(q.ensina)!
          expect(
            ensinadoEm,
            `${curso}/${sec.id}/${q.level}: "${q.ensina}" é ensinada em ${NIVEIS[ensinadoEm]}`,
          ).toBeLessThanOrEqual(NIVEIS.indexOf(q.level))
        }
      }
    }
  })

  it('casa a gramática com o nível exato, porque ela é a espinha da escada', () => {
    // Nas outras seções o item pode puxar conteúdo de antes. Na gramática
    // não: é a estrutura que marca o degrau, e um degrau medido com a régua
    // do degrau de baixo não mede nada.
    for (const [curso, secoes, modulos] of CURSOS) {
      const unidades = unidadesPorNivel(modulos)
      const gramatica = secoes.find(s => s.id === 'grammar')!
      for (const q of gramatica.questions) {
        expect(
          NIVEIS[unidades.get(q.ensina)!],
          `${curso}/grammar/${q.level}: "${q.ensina}"`,
        ).toBe(q.level)
      }
    }
  })
})

describe('a escada que decide o nível', () => {
  /** Responde o teste acertando só o que está em `acerta`, e errando o resto. */
  const responder = (secoes: readonly Secao[], acerta: (q: { level: Nivel }) => boolean) =>
    Object.fromEntries(secoes.map(sec => [
      sec.id,
      sec.questions.map(q => acerta(q) ? q.ans : (q.ans + 1) % q.opts.length),
    ]))

  it('chega ao C2 de quem acerta tudo — que antes era impossível', () => {
    // O C2 não tinha questão nenhuma, então nenhuma resposta chegava lá,
    // enquanto a tela de abertura prometia "de A1 a C2".
    for (const [curso, secoes] of BANCOS) {
      const r = calculateResult(responder(secoes, () => true), secoes)
      expect(r.level, curso).toBe('C2')
      expect(r.totalCorrect, curso).toBe(TOTAL_DE_QUESTOES)
      expect(r.pct, curso).toBe(100)
    }
  })

  it('para no primeiro nível que a pessoa não sustentou', () => {
    for (const [curso, secoes] of BANCOS) {
      // Acerta tudo até o B1 e erra do B2 para cima.
      const ate = (teto: Nivel) => (q: { level: Nivel }) =>
        NIVEIS.indexOf(q.level) <= NIVEIS.indexOf(teto)
      for (const teto of NIVEIS) {
        expect(calculateResult(responder(secoes, ate(teto)), secoes).level, `${curso}/${teto}`).toBe(teto)
      }
    }
  })

  it('não promove quem acerta o topo e erra a base', () => {
    // Cinco acertos de C2 com o A2 errado não é C2: é sorte, ou chute.
    for (const [curso, secoes] of BANCOS) {
      const r = calculateResult(responder(secoes, q => q.level === 'C2'), secoes)
      expect(r.level, curso).toBe('A1')
    }
  })

  it('dá A1 a quem erra tudo, em vez de quebrar', () => {
    for (const [curso, secoes] of BANCOS) {
      const r = calculateResult(responder(secoes, () => false), secoes)
      expect(r.level, curso).toBe('A1')
      expect(r.totalCorrect, curso).toBe(0)
    }
  })

  it('aguenta o teste entregue pela metade, sem responder', () => {
    for (const [curso, secoes] of BANCOS) {
      const vazio = Object.fromEntries(secoes.map(s => [s.id, s.questions.map(() => null)]))
      const r = calculateResult(vazio, secoes)
      expect(r.level, curso).toBe('A1')
      expect(r.totalCorrect, curso).toBe(0)
      expect(r.strengths, curso).toEqual([])
    }
  })

  it('precisa de três dos cinco para subir um nível', () => {
    // O corte é 60%. Duas de cinco não sobe; três sobe.
    for (const [curso, secoes] of BANCOS) {
      for (const quantas of [2, 3]) {
        let vistas = 0
        const r = calculateResult(
          responder(secoes, q => q.level === 'A1' || (q.level === 'A2' && vistas++ < quantas)),
          secoes,
        )
        expect(r.level, `${curso}/${quantas} acertos no A2`).toBe(quantas >= 3 ? 'A2' : 'A1')
      }
    }
  })
})

describe('onde a resposta certa aparece na tela', () => {
  /** Em que posição da tela cai a alternativa certa de cada questão. */
  const posicaoDaCerta = (secoes: readonly Secao[]) =>
    secoes.flatMap((sec, si) =>
      sec.questions.map((q, qi) =>
        opcoesNaTela(q, si, qi).findIndex(o => o.original === q.ans)))

  /** Responde o teste inteiro clicando sempre na mesma posição da tela. */
  const chutarSempre = (secoes: readonly Secao[], posicao: number) =>
    Object.fromEntries(secoes.map((sec, si) => [
      sec.id,
      sec.questions.map((q, qi) => opcoesNaTela(q, si, qi)[posicao]?.original ?? null),
    ]))

  it('devolve as mesmas alternativas, só em outra ordem', () => {
    for (const [curso, secoes] of BANCOS) {
      secoes.forEach((sec, si) => sec.questions.forEach((q, qi) => {
        const tela = opcoesNaTela(q, si, qi)
        const onde = `${curso}/${sec.id}/${qi}`
        expect(tela.length, onde).toBe(q.opts.length)
        expect([...tela.map(o => o.texto)].sort(), onde).toEqual([...q.opts].sort())
        // O índice que viaja no clique tem que apontar para o texto mostrado:
        // é com ele que calculateResult compara, e trocá-los corrigiria a
        // questão errada sem nenhum sintoma visível na tela.
        for (const o of tela) expect(q.opts[o.original], `${onde}/${o.texto}`).toBe(o.texto)
        expect(new Set(tela.map(o => o.original)).size, onde).toBe(q.opts.length)
      }))
    }
  })

  it('não deixa ninguém passar clicando sempre na mesma posição', () => {
    // O defeito que isto guarda: no banco, a resposta certa do teste de
    // português era a SEGUNDA alternativa em 22 das 30 questões. Quem
    // clicasse na segunda das trinta vezes saía classificado como C2 —
    // proficiente — sem ler uma palavra de português. No inglês o mesmo
    // chute dava 19 acertos.
    for (const [curso, secoes] of BANCOS) {
      for (let posicao = 0; posicao < 4; posicao++) {
        const r = calculateResult(chutarSempre(secoes, posicao), secoes)
        expect(r.level, `${curso}/sempre na posição ${posicao}`).toBe('A1')
      }
    }
  })

  it('espalha a certa pelas quatro posições, em vez de empilhar numa', () => {
    for (const [curso, secoes] of BANCOS) {
      const hist = [0, 0, 0, 0]
      for (const p of posicaoDaCerta(secoes)) {
        expect(p, `${curso}: alternativa certa fora da tela`).toBeGreaterThanOrEqual(0)
        hist[p]++
      }
      const total = hist.reduce((a, b) => a + b, 0)
      for (const [posicao, n] of hist.entries()) {
        // Com quatro posições o esperado é 25% em cada. A folga é larga de
        // propósito — o que se guarda aqui é o viés grosseiro, não a
        // uniformidade perfeita.
        expect(n / total, `${curso}/posição ${posicao} concentra demais`).toBeLessThan(0.45)
        expect(n / total, `${curso}/posição ${posicao} quase não é usada`).toBeGreaterThan(0.1)
      }
    }
  })

  it('gira igual nas duas visitas à mesma seção', () => {
    // A pessoa pode voltar uma seção com "← Voltar". Se o giro mudasse, ela
    // encontraria a própria resposta marcada em outra alternativa.
    for (const [, secoes] of BANCOS) {
      secoes.forEach((sec, si) => sec.questions.forEach((q, qi) => {
        expect(opcoesNaTela(q, si, qi)).toEqual(opcoesNaTela(q, si, qi))
      }))
    }
  })
})

describe('o gabarito que o aluno lê no fim', () => {
  const marcar = (secoes: readonly Secao[], escolha: (q: Secao['questions'][number]) => number | null) =>
    Object.fromEntries(secoes.map(sec => [sec.id, sec.questions.map(escolha)]))

  it('devolve as trinta questões, na ordem em que foram mostradas', () => {
    for (const [curso, secoes] of BANCOS) {
      const itens = revisar(marcar(secoes, q => q.ans), secoes)
      expect(itens.length, curso).toBe(TOTAL_DE_QUESTOES)
      expect(itens.map(i => i.numero), curso).toEqual(
        Array.from({ length: TOTAL_DE_QUESTOES }, (_, i) => i + 1))
      expect(itens.every(i => i.acertou), curso).toBe(true)
    }
  })

  it('diz o que era certo e o que a pessoa marcou', () => {
    for (const [curso, secoes] of BANCOS) {
      const itens = revisar(marcar(secoes, q => (q.ans + 1) % q.opts.length), secoes)
      for (const i of itens) {
        expect(i.acertou, `${curso}/${i.numero}`).toBe(false)
        expect(i.certa, `${curso}/${i.numero}`).toBeTruthy()
        expect(i.marcada, `${curso}/${i.numero}`).not.toBe(i.certa)
      }
    }
  })

  it('separa "deixou em branco" de "marcou a errada"', () => {
    // Em branco sempre contou como erro na nota, e a tela dizia a mesma
    // coisa dos dois casos. São coisas diferentes para quem está lendo.
    for (const [curso, secoes] of BANCOS) {
      const itens = revisar(marcar(secoes, () => null), secoes)
      expect(itens.every(i => i.marcada === null), curso).toBe(true)
      expect(itens.every(i => !i.acertou), curso).toBe(true)
    }
  })

  it('aponta para dentro do curso, nomeando a unidade de cada questão', () => {
    // É o que faz o erro virar endereço: "você errou isto, e isto está na
    // unidade tal". O nome vem de `ensina`, que outro teste aqui confere
    // contra o currículo.
    for (const [curso, secoes] of BANCOS) {
      for (const i of revisar(marcar(secoes, () => null), secoes)) {
        expect(i.ensina, `${curso}/${i.numero}`).toBeTruthy()
        expect(i.secaoNome, `${curso}/${i.numero}`).toBeTruthy()
        expect(NIVEIS, `${curso}/${i.numero}`).toContain(i.level)
      }
    }
  })
})

describe('a nota é fechada no servidor', () => {
  /**
   * `/api/results` é público, porque o teste é público. Ele recebia do
   * navegador o nível, a porcentagem e os pontos fortes já prontos e
   * gravava sem olhar: um POST à mão punha um C2 no painel do professor,
   * com um nome de qualquer tamanho. Agora chegam as respostas e a nota é
   * recalculada lá.
   */
  const respondendo = (secoes: readonly Secao[], escolha: (q: Secao['questions'][number]) => number | null) =>
    Object.fromEntries(secoes.map(sec => [sec.id, sec.questions.map(escolha)]))

  it('aceita um teste respondido de verdade', () => {
    for (const [curso, secoes] of BANCOS) {
      const cru = respondendo(secoes, q => q.ans)
      const lido = lerRespostas(cru, secoes)
      expect(lido, curso).not.toBeNull()
      expect(calculateResult(lido!, secoes).level, curso).toBe('C2')
    }
  })

  it('recusa o que não tem a forma de um teste', () => {
    for (const [curso, secoes] of BANCOS) {
      for (const lixo of [null, undefined, 'C2', 42, [], {}, { vocab: [] }]) {
        expect(lerRespostas(lixo, secoes), `${curso}/${JSON.stringify(lixo)}`).toBeNull()
      }
      // Uma seção com o número errado de respostas também não serve.
      const curto = respondendo(secoes, q => q.ans)
      curto[secoes[0].id] = curto[secoes[0].id].slice(1)
      expect(lerRespostas(curto, secoes), curso).toBeNull()
    }
  })

  it('trata índice inventado como questão em branco, e não como acerto', () => {
    for (const [curso, secoes] of BANCOS) {
      const forjado = lerRespostas(respondendo(secoes, () => 99), secoes)
      expect(forjado, curso).not.toBeNull()
      const r = calculateResult(forjado!, secoes)
      expect(r.totalCorrect, curso).toBe(0)
      expect(r.level, curso).toBe('A1')
    }
  })

  it('aceita o teste entregue pela metade', () => {
    for (const [curso, secoes] of BANCOS) {
      const lido = lerRespostas(respondendo(secoes, () => null), secoes)
      expect(lido, curso).not.toBeNull()
      expect(calculateResult(lido!, secoes).totalCorrect, curso).toBe(0)
    }
  })

  it('tem um nome para cada nível nos dois cursos', () => {
    // O servidor grava este nome; sem ele a tela do professor fica com um
    // campo vazio, e com ele vindo do cliente ficava com o que mandassem.
    for (const curso of ['pt', 'en'] as const)
      for (const nivel of NIVEIS) expect(NOME_DO_NIVEL[curso][nivel], `${curso}/${nivel}`).toBeTruthy()
  })
})

describe('a rota que grava o resultado', () => {
  const rota = readFileSync(join(__dirname, '..', 'app/api/results/route.ts'), 'utf8')
  const post = rota.slice(rota.indexOf('export async function POST'))

  it('recalcula em vez de acreditar no corpo', () => {
    expect(post).toContain('calculateResult')
    expect(post).toContain('lerRespostas')
  })

  it('não lê nota nenhuma do que o navegador mandou', () => {
    // O defeito volta por conveniência: alguém reintroduz `body.level` para
    // "não recalcular" e o painel do professor para de valer.
    for (const campo of ['body.level', 'body.pct', 'body.totalCorrect', 'body.levelName',
                         'body.strengths', 'body.weaknesses', 'body.skillPcts', 'body.recommendation'])
      expect(post, campo).not.toContain(campo)
    // Nem por desestruturação.
    expect(post).not.toMatch(/const \{[^}]*\blevel\b[^}]*\} = body/)
  })

  it('corta o nome, que é a única coisa que o aluno escreve', () => {
    expect(post).toMatch(/\.slice\(0, \d+\)/)
  })
})

describe('a tela do teste', () => {
  const pagina = readFileSync(join(__dirname, '..', 'app/test/page.tsx'), 'utf8')

  it('lê o banco do módulo, e não de uma cópia dentro da página', () => {
    expect(pagina).toContain("from '@/lib/placement-test'")
    expect(pagina).not.toMatch(/const SECTIONS_(PT|EN) = \[/)
  })

  it('pinta o nível pelo nível da questão, não pelo da seção', () => {
    // Uma questão de C2 numa seção pintada de A1 aparecia como se fosse A1.
    expect(pagina).toContain('var(--lvl-${q.level.toLowerCase()}-bg)')
    expect(pagina).not.toMatch(/background: sec\.color/)
  })

  it('não crava o total de questões na contagem', () => {
    const corpo = pagina
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    expect(corpo).toContain('TOTAL_DE_QUESTOES')
    expect(corpo).not.toMatch(/\/ 30\b/)
  })
})

describe('a escada exige mais quanto mais alto o nível', () => {
  /**
   * O defeito que isto guarda foi encontrado por um aluno de verdade: ele
   * acertou 23 de 30 e saiu C2.
   *
   * A régua pedia 60% em todas as faixas, do A1 ao C2 — ou seja, três de
   * cinco bastavam tanto para dizer "você é iniciante" quanto "você tem
   * domínio quase nativo". 18 de 30 devolviam C2.
   *
   * Nenhum teste pegava isso porque todos checavam a DIREÇÃO da escada
   * (quem acerta até o B1 sai B1), e nenhum checava o quanto ela exige.
   */

  /** Acerta exatamente `quantos` na faixa de cada nível, pelo perfil dado. */
  const porPerfil = (secoes: readonly Secao[], perfil: Record<Nivel, number>) => {
    const usados: Record<string, number> = {}
    return Object.fromEntries(secoes.map(sec => [
      sec.id,
      sec.questions.map(q => {
        usados[q.level] = (usados[q.level] ?? 0) + 1
        return usados[q.level] <= perfil[q.level] ? q.ans : (q.ans + 1) % q.opts.length
      }),
    ]))
  }

  /**
   * Quantas questões cada NÍVEL tem — contado do banco, não cravado.
   *
   * Não confundir com QUESTOES_POR_SECAO, que é outro eixo: as mesmas 30
   * questões se dividem em 5 seções de 6 (as habilidades) e em 6 níveis de
   * 5 (A1 a C2). Escrevi este teste usando a constante errada e ele acusou.
   */
  const porNivel = (secoes: readonly Secao[]): number => {
    const conta: Record<string, number> = {}
    for (const sec of secoes) for (const q of sec.questions) conta[q.level] = (conta[q.level] ?? 0) + 1
    const valores = [...new Set(Object.values(conta))]
    expect(valores, 'os níveis têm quantidades diferentes de questões').toHaveLength(1)
    return valores[0]
  }

  it('a barra sobe, nunca desce', () => {
    let anterior = 0
    for (const lv of NIVEIS) {
      expect(ACERTOS_PARA_O_NIVEL[lv], lv).toBeGreaterThanOrEqual(anterior)
      anterior = ACERTOS_PARA_O_NIVEL[lv]
    }
    // E no topo não dá para errar nenhuma: é o teto da escala, e não há
    // nível acima para absorver um engano.
    for (const [curso, secoes] of BANCOS) {
      expect(ACERTOS_PARA_O_NIVEL.C2, curso).toBe(porNivel(secoes))
    }
  })

  it('23 de 30 espalhados NÃO é C2 — o caso que começou isto', () => {
    for (const [curso, secoes] of BANCOS) {
      const casos: [Record<Nivel, number>, Nivel][] = [
        [{ A1: 4, A2: 4, B1: 4, B2: 4, C1: 4, C2: 3 }, 'C1'],
        [{ A1: 5, A2: 5, B1: 4, B2: 4, C1: 3, C2: 2 }, 'B2'],
        [{ A1: 5, A2: 5, B1: 5, B2: 4, C1: 3, C2: 1 }, 'B2'],
      ]
      for (const [perfil, esperado] of casos) {
        const r = calculateResult(porPerfil(secoes, perfil), secoes)
        expect(r.totalCorrect, `${curso}`).toBe(23)
        expect(r.level, `${curso} / ${JSON.stringify(perfil)}`).toBe(esperado)
      }
    }
  })

  it('três de cinco não bastam mais do B1 para cima', () => {
    // Era exatamente isto que deixava a escada inteira subir com
    // conhecimento parcial.
    for (const [curso, secoes] of BANCOS) {
      const r = calculateResult(porPerfil(secoes, { A1: 5, A2: 5, B1: 3, B2: 5, C1: 5, C2: 5 }), secoes)
      expect(r.level, curso).toBe('A2')
    }
  })

  it('quatro de cinco no C2 dá C1, não C2', () => {
    for (const [curso, secoes] of BANCOS) {
      const r = calculateResult(porPerfil(secoes, { A1: 5, A2: 5, B1: 5, B2: 5, C1: 5, C2: 4 }), secoes)
      expect(r.level, curso).toBe('C1')
    }
  })

  it('o topo pede as faixas E um mínimo no teste inteiro', () => {
    // Vencer as seis faixas no mínimo soma 23 de 30, e 23 não é "domínio
    // quase nativo" — é alguém que foi bem e errou sete. O topo ganhou uma
    // segunda condição, que só ele tem.
    for (const [curso, secoes] of BANCOS) {
      // Todas as faixas vencidas, mas um acerto abaixo do mínimo geral.
      const quase = calculateResult(porPerfil(secoes, { A1: 5, A2: 5, B1: 4, B2: 4, C1: 4, C2: 5 }), secoes)
      expect(quase.totalCorrect, curso).toBe(27)
      expect(quase.level, `${curso}: 27 não é C2`).toBe('C1')

      // Um acerto a mais, e chega.
      const chegou = calculateResult(porPerfil(secoes, { A1: 5, A2: 5, B1: 5, B2: 4, C1: 4, C2: 5 }), secoes)
      expect(chegou.totalCorrect, curso).toBe(28)
      expect(chegou.level, `${curso}: 28 é C2`).toBe('C2')
    }
  })

  it('o mínimo geral não salva quem reprovou numa faixa', () => {
    // 28 acertos com o B1 fraco não é C2 — e esse perfil, se aparecer de
    // verdade, diz mais sobre a questão de B1 do que sobre a pessoa.
    for (const [curso, secoes] of BANCOS) {
      const r = calculateResult(porPerfil(secoes, { A1: 5, A2: 5, B1: 3, B2: 5, C1: 5, C2: 5 }), secoes)
      expect(r.totalCorrect, curso).toBe(28)
      expect(r.level, curso).toBe('A2')
    }
  })

  it('só o topo tem mínimo geral — os outros níveis não estreitam a porta', () => {
    // Exigir um mínimo geral nos níveis de baixo prenderia no A1 quem errou
    // uma questão fácil por distração. A exigência do topo não pode
    // estreitar a entrada.
    for (const lv of NIVEIS) {
      if (lv === NIVEIS[NIVEIS.length - 1]) continue
      expect(MINIMO_GERAL[lv], lv).toBe(0)
    }
    expect(MINIMO_GERAL[NIVEIS[NIVEIS.length - 1]]).toBeGreaterThan(0)
  })

  it('mas quem sabe de verdade continua chegando ao C2', () => {
    // A régua não pode punir quem merece: uma única falha numa faixa
    // intermediária não derruba o resultado, desde que a faixa seja vencida.
    for (const [curso, secoes] of BANCOS) {
      const r = calculateResult(porPerfil(secoes, { A1: 5, A2: 5, B1: 4, B2: 5, C1: 4, C2: 5 }), secoes)
      expect(r.level, curso).toBe('C2')
    }
  })

  it('nenhum nível é alcançável com menos de 60% da faixa', () => {
    // O piso antigo continua sendo piso: a régua só ficou mais exigente.
    for (const [curso, secoes] of BANCOS) {
      const total = porNivel(secoes)
      for (const lv of NIVEIS) {
        expect(ACERTOS_PARA_O_NIVEL[lv] / total, `${curso}/${lv}`).toBeGreaterThanOrEqual(0.6)
      }
    }
  })
})
