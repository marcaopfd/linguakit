import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import {
  NIVEIS, QUESTOES_POR_SECAO, SECTIONS_EN, SECTIONS_PT, TOTAL_DE_QUESTOES,
  ACERTOS_MINIMOS, NOME_DO_NIVEL, ONDE_SE_ENSINA, calculateResult, lerRespostas,
  ERROS_PARA_REVISAR, errosParaRevisar, ondeSeEnsina, opcoesNaTela, respondidas, revisar,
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

  /** O código sem comentário nenhum: eles falam de nível o tempo todo. */
  const corpoDaPagina = pagina
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

  it('não diz o nível da questão enquanto a prova está acontecendo', () => {
    /*
     * Quem lê "C2" antes de ler a pergunta já decidiu que não sabe, e chuta
     * ou pula; quem lê "A1" e trava sai humilhado por uma questão que o
     * teste pôs ali para começar fácil. Nos dois casos o selo mede a
     * confiança da pessoa, não a língua dela.
     *
     * A tela da prova é o trecho até a tela de resultado. `q` é a questão
     * sendo respondida — na revisão o item se chama `item`.
     */
    const prova = corpoDaPagina.slice(0, corpoDaPagina.indexOf("screen === 'result'"))
    expect(prova).not.toMatch(/\{q\.level\}/)
    expect(prova).not.toMatch(/q\.level\.toLowerCase\(\)/)
  })

  it('pinta o nível pelo nível da questão, não pelo da seção, na revisão', () => {
    // Uma questão de C2 numa seção pintada de A1 aparecia como se fosse A1.
    // Na revisão o selo existe e serve: lá ele explica o erro, não o antecipa.
    expect(corpoDaPagina).toContain('var(--lvl-${item.level.toLowerCase()}-bg)')
    expect(corpoDaPagina).toMatch(/\{item\.level\}/)
    expect(pagina).not.toMatch(/background: sec\.color/)
  })

  it('avisa antes de avançar deixando questão em branco', () => {
    /*
     * Pular uma seção inteira sem perceber e descobrir no resultado que
     * cinco questões contaram como erro é o tipo de coisa que faz a pessoa
     * achar que o teste está errado. O aviso não prende ninguém: o segundo
     * toque passa.
     */
    expect(corpoDaPagina).toMatch(/emBrancoAqui > 0 && !avisado/)
    expect(corpoDaPagina).toMatch(/setAvisado\(true\)/)
    // E tem de haver saída: sem isto o aviso vira uma parede.
    expect(corpoDaPagina).toMatch(/Continuar mesmo assim/)
    expect(corpoDaPagina).toMatch(/Carry on anyway/)
  })

  it('manda o aluno para a unidade que ensina o que ele errou', () => {
    // "O curso ensina isto em: Making Plans" e ponto final deixava o
    // trabalho chato para quem acabou de errar: achar a unidade sozinho.
    expect(corpoDaPagina).toMatch(/ondeSeEnsina\(course, item\.ensina\)/)
    expect(corpoDaPagina).toMatch(/\/learn\/\$\{studentId\}\/lesson\//)
    // Sem conta gravada continua sendo texto: /learn/null/... é pior que nada.
    expect(corpoDaPagina).toMatch(/studentId && ondeSeEnsina/)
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

describe('o nível sai da contagem de acertos', () => {
  /**
   * Duas versões antes disto decidiam por FAIXA: subir enquanto cada bloco
   * de cinco questões fosse vencido. A primeira pedia 60% em todas, e 18 de
   * 30 davam C2 — um aluno de verdade acertou 23 e saiu C2. A segunda
   * apertou a barra por faixa, e aí produziu o resultado que matou a ideia:
   * 28 acertos de 30 devolvendo A2, porque a pessoa tropeçou no bloco do B1.
   *
   * Ninguém que acerta 28 é A2. E a premissa não se sustenta: quem é C2 não
   * erra o A1 — se errou, foi distração, que não deveria custar cinco
   * níveis, ou a questão está mal feita.
   */

  /** Responde certo as `n` primeiras questões do teste, na ordem. */
  const acertarN = (secoes: readonly Secao[], n: number) => {
    let dados = 0
    return Object.fromEntries(secoes.map(sec => [
      sec.id,
      sec.questions.map(q => (dados++ < n ? q.ans : (q.ans + 1) % q.opts.length)),
    ]))
  }

  it('o mesmo total dá sempre o mesmo nível, não importa onde se errou', () => {
    // Era isto que quebrava: 28 acertos podiam dar C2 ou A2 conforme a
    // posição dos dois erros.
    for (const [curso, secoes] of BANCOS) {
      const porPosicao: string[] = []
      for (let desloca = 0; desloca < 6; desloca++) {
        let i = 0
        const resp = Object.fromEntries(secoes.map(sec => [
          sec.id,
          sec.questions.map(q => {
            const errar = (i++ % 15) === desloca * 2
            return errar ? (q.ans + 1) % q.opts.length : q.ans
          }),
        ]))
        const r = calculateResult(resp, secoes)
        expect(r.totalCorrect, curso).toBe(28)
        porPosicao.push(r.level)
      }
      expect(new Set(porPosicao).size, `${curso}: ${porPosicao.join(',')}`).toBe(1)
    }
  })

  it('28 de 30 é C2, e 27 não é', () => {
    for (const [curso, secoes] of BANCOS) {
      expect(calculateResult(acertarN(secoes, 28), secoes).level, curso).toBe('C2')
      expect(calculateResult(acertarN(secoes, 27), secoes).level, curso).toBe('C1')
    }
  })

  it('cada corte da escala devolve o seu nível, e um a menos devolve o anterior', () => {
    for (const [curso, secoes] of BANCOS) {
      NIVEIS.forEach((lv, i) => {
        const corte = ACERTOS_MINIMOS[lv]
        expect(calculateResult(acertarN(secoes, corte), secoes).level, `${curso}/${lv}`).toBe(lv)
        if (i > 0) {
          expect(calculateResult(acertarN(secoes, corte - 1), secoes).level, `${curso}/${lv}-1`).toBe(NIVEIS[i - 1])
        }
      })
    }
  })

  it('a escala sobe e cobre de zero ao total', () => {
    expect(ACERTOS_MINIMOS[NIVEIS[0]]).toBe(0)
    expect(ACERTOS_MINIMOS[NIVEIS[NIVEIS.length - 1]]).toBeLessThanOrEqual(TOTAL_DE_QUESTOES)
    let anterior = -1
    for (const lv of NIVEIS) {
      expect(ACERTOS_MINIMOS[lv], lv).toBeGreaterThan(anterior)
      anterior = ACERTOS_MINIMOS[lv]
    }
  })

  it('quem responde ao acaso não sai do A1', () => {
    // São 4 alternativas e 30 questões: o chute puro acerta 7,5 em média.
    // Se o corte do A2 ficasse abaixo disso, o teste inventaria
    // conhecimento que ninguém demonstrou.
    const porChute = TOTAL_DE_QUESTOES * 0.25
    expect(ACERTOS_MINIMOS.A2).toBeGreaterThan(porChute * 1.5)
  })
})

describe('o endereço da unidade que ensina cada item', () => {
  /**
   * ONDE_SE_ENSINA é escrito a mão porque a tela do teste roda no navegador
   * e os currículos somam ~835 KB. O preço de escrever a mão é envelhecer,
   * e é isto que cobra o preço: cada linha é conferida contra o currículo
   * de verdade.
   */
  it('aponta para uma unidade que existe e que tem aquele título', () => {
    for (const [curso, modulos] of [['pt', MODULES], ['en', EN_MODULES]] as const) {
      for (const [titulo, onde] of Object.entries(ONDE_SE_ENSINA[curso])) {
        const mod = modulos.find(m => m.id === onde.mod)
        expect(mod, `${curso}: módulo "${onde.mod}" não existe`).toBeTruthy()
        const unidade = mod!.units[onde.unit]
        expect(unidade, `${curso}: ${onde.mod}/${onde.unit} não existe`).toBeTruthy()
        expect(unidade.title, `${curso}: ${onde.mod}/${onde.unit}`).toBe(titulo)
      }
    }
  })

  it('cobre toda unidade que alguma questão cita', () => {
    // Uma questão cujo `ensina` não está no mapa perde o link e some da fila
    // de revisão — calada, porque o texto continua aparecendo igual.
    for (const [curso, secoes] of [['pt', SECTIONS_PT], ['en', SECTIONS_EN]] as const) {
      const faltam = [...new Set(secoes.flatMap(s => s.questions.map(q => q.ensina)))]
        .filter(t => !ondeSeEnsina(curso, t))
      expect(faltam, `${curso}: sem endereço: ${faltam.join(', ')}`).toEqual([])
    }
  })

  it('não guarda endereço de unidade que nenhuma questão cita', () => {
    for (const [curso, secoes] of [['pt', SECTIONS_PT], ['en', SECTIONS_EN]] as const) {
      const citados = new Set(secoes.flatMap(s => s.questions.map(q => q.ensina)))
      const sobrando = Object.keys(ONDE_SE_ENSINA[curso]).filter(t => !citados.has(t))
      expect(sobrando, `${curso}: sobrando: ${sobrando.join(', ')}`).toEqual([])
    }
  })

  it('não confunde os dois cursos', () => {
    // "Idiomatic Portuguese" não existe no currículo de inglês, e mandar o
    // aluno de inglês para lá daria 404 — ou, pior, para a unidade errada.
    expect(ondeSeEnsina('en', 'Idiomatic Portuguese')).toBeNull()
    expect(ondeSeEnsina('pt', 'Idiomatic English')).toBeNull()
  })
})

describe('os erros do teste viram fila de revisão', () => {
  /**
   * Antes disto a prova media e ia embora: a pessoa lia o gabarito uma vez e
   * entrava num curso que não sabia nada do que ela tinha acabado de errar.
   */

  /** Responde tudo errado, de propósito. */
  const tudoErrado = (secoes: readonly Secao[]) =>
    Object.fromEntries(secoes.map(s => [
      s.id,
      s.questions.map(q => (q.ans === 0 ? 1 : 0)),
    ]))

  /** Deixa tudo em branco. */
  const tudoEmBranco = (secoes: readonly Secao[]) =>
    Object.fromEntries(secoes.map(s => [s.id, s.questions.map(() => null)]))

  it('não enfileira nada de quem acertou tudo', () => {
    const gabarito = Object.fromEntries(
      SECTIONS_EN.map(s => [s.id, s.questions.map(q => q.ans)]))
    expect(errosParaRevisar(gabarito, SECTIONS_EN, 'en')).toEqual([])
  })

  it('para em dez, mesmo errando as trinta', () => {
    // A fila é o que a pessoa vê como "seus erros". Abrir a conta com trinta
    // cartões pendentes é a maneira mais rápida de ela nunca abrir a fila.
    const fila = errosParaRevisar(tudoErrado(SECTIONS_EN), SECTIONS_EN, 'en')
    expect(fila).toHaveLength(ERROS_PARA_REVISAR)
    expect(ERROS_PARA_REVISAR).toBeLessThan(TOTAL_DE_QUESTOES)
  })

  it('começa pelos mais básicos, não pela ordem da prova', () => {
    /*
     * Um aluno de B1 que errou um item de A2 tem um buraco EMBAIXO do que
     * ele já estuda, e é esse que vale tapar antes. Na ordem da prova as
     * dez vagas iriam para a seção de vocabulário inteira, A1 a C2, e as
     * outras quatro seções não entrariam.
     */
    const fila = errosParaRevisar(tudoErrado(SECTIONS_PT), SECTIONS_PT, 'pt')
    const niveis = fila.map(e => e.itemKey.split(':')[2])
    expect(niveis.slice(0, 5)).toEqual(['A1', 'A1', 'A1', 'A1', 'A1'])
    expect(niveis.slice(5)).toEqual(['A2', 'A2', 'A2', 'A2', 'A2'])
    // E as cinco seções aparecem, em vez de uma só.
    expect(new Set(fila.map(e => e.itemKey.split(':')[1])).size).toBe(SECTIONS_PT.length)
  })

  it('conta questão em branco como erro, que é como a nota conta', () => {
    expect(errosParaRevisar(tudoEmBranco(SECTIONS_EN), SECTIONS_EN, 'en'))
      .toHaveLength(ERROS_PARA_REVISAR)
  })

  it('aponta para uma unidade de verdade, no currículo do curso certo', () => {
    for (const [curso, secoes, modulos] of CURSOS) {
      const fila = errosParaRevisar(tudoErrado(secoes), secoes, curso as 'en' | 'pt')
      for (const e of fila) {
        const mod = modulos.find(m => m.id === e.moduleId)
        expect(mod, `${curso}: ${e.moduleId}`).toBeTruthy()
        expect(mod!.units[e.unitIndex], `${curso}: ${e.moduleId}/${e.unitIndex}`).toBeTruthy()
      }
    }
  })

  it('dá a cada erro uma chave própria, que não colide com a de um exercício', () => {
    // (aluno, módulo, unidade, chave) é único no banco: chave repetida faz
    // o segundo erro sumir calado, e chave sem prefixo poderia esbarrar na
    // de um exercício da mesma unidade.
    const fila = errosParaRevisar(tudoErrado(SECTIONS_EN), SECTIONS_EN, 'en')
    expect(new Set(fila.map(e => e.itemKey)).size).toBe(fila.length)
    for (const e of fila) expect(e.itemKey.startsWith('nivelamento:')).toBe(true)
  })

  it('rotula o cartão na língua que o aluno lê', () => {
    // O rótulo vai cru para a tela da revisão: quem estuda inglês é
    // brasileiro e lê em português, e vice-versa.
    expect(errosParaRevisar(tudoErrado(SECTIONS_EN), SECTIONS_EN, 'en')[0].exerciseType)
      .toBe('Teste de nivelamento')
    expect(errosParaRevisar(tudoErrado(SECTIONS_PT), SECTIONS_PT, 'pt')[0].exerciseType)
      .toBe('Placement test')
  })

  it('leva a pergunta e a resposta certa, que é o que o cartão mostra', () => {
    const fila = errosParaRevisar(tudoErrado(SECTIONS_EN), SECTIONS_EN, 'en')
    for (const e of fila) {
      expect(e.question.length, e.itemKey).toBeGreaterThan(0)
      expect(e.expected.length, e.itemKey).toBeGreaterThan(0)
      expect(e.question.length).toBeLessThanOrEqual(500)
      expect(e.expected.length).toBeLessThanOrEqual(500)
    }
  })
})

describe('o contador de respondidas', () => {
  it('conta resposta, não seção visitada', () => {
    /*
     * A conta vivia na tela e dava a seção já passada por inteira, como se
     * avançar valesse responder: quem deixava a primeira seção com uma
     * resposta só via 1/30 virar 6/30 ao avançar, e a barra andar um quinto
     * sem que nada tivesse sido respondido. Era justamente o número que o
     * aviso de questões em branco existe para mostrar.
     */
    const quase = Object.fromEntries(SECTIONS_EN.map((s, si) => [
      s.id,
      s.questions.map((q, qi) => (si === 0 && qi === 0 ? q.ans : null)),
    ]))
    expect(respondidas(quase, SECTIONS_EN)).toBe(1)
  })

  it('chega ao total quando tudo foi respondido', () => {
    const tudo = Object.fromEntries(SECTIONS_EN.map(s => [s.id, s.questions.map(q => q.ans)]))
    expect(respondidas(tudo, SECTIONS_EN)).toBe(TOTAL_DE_QUESTOES)
  })

  it('aguenta uma seção que não está no mapa de respostas', () => {
    // A tela monta o mapa a partir das seções, mas um estado guardado de
    // antes de uma seção nova existir chegaria sem a chave dela.
    expect(respondidas({}, SECTIONS_EN)).toBe(0)
  })
})
