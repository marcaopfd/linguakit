import { readFileSync } from 'fs'
import { join } from 'path'
import { createElement, type ReactElement } from 'react'
import { renderToBuffer } from '@react-pdf/renderer'
import { inflateSync } from 'zlib'
import { describe, expect, it } from 'vitest'
import { semComentarios } from './sem-comentarios'
import { EN_MODULES } from '@/lib/curriculum-en'
import { MODULES } from '@/lib/curriculum'
import { UnitPDF } from '@/lib/pdf-template'
import { KitDeBolsoPDF } from '@/lib/pdf-kit'
import { ChecklistDaChegadaPDF } from '@/lib/pdf-chegada'
import { FRASE_DO_BALCAO, ITENS_DA_CHEGADA } from '@/lib/trilhas/chegada'
import { paraPdf, T } from '@/lib/pdf-texto'
import { TRILHAS } from '@/lib/trilhas'
import type { Frase, Trilha } from '@/lib/trilhas/tipos'
import { frasesDoKit, TAMANHO_DO_KIT } from '@/lib/trilhas/kit'

/**
 * O que o PDF REALMENTE desenhou.
 *
 * Este teste renderiza o arquivo de verdade e lê os fluxos de texto de
 * volta, porque o modo de falhar aqui é silencioso: a Helvetica das fontes
 * padrão do PDF só conhece o Latin-1 e DESCARTA o resto sem erro nenhum. Um
 * teste que lesse o código-fonte veria a seta no lugar e não veria que ela
 * não chega ao papel.
 */
function textoDoPdf(buf: Buffer): string {
  const bin = buf.toString('latin1')
  const runs: string[] = []
  for (const m of bin.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
    let c: string
    try { c = inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1') } catch { continue }
    for (const tj of c.matchAll(/\[([^\]]*)\]\s*TJ/g)) {
      const hex = [...tj[1].matchAll(/<([0-9a-fA-F]*)>/g)].map(h => h[1]).join('')
      if (hex) runs.push(Buffer.from(hex, 'hex').toString('latin1'))
    }
  }
  return runs.join('\n')
}

/**
 * O MESMO texto, mas emendado sem separador nenhum.
 *
 * Cada pedaço de um `<T>` vira um desenho seu no fluxo do PDF, e é entre um
 * desenho e o outro que o espaço se perde. `textoDoPdf` põe `\n` entre eles
 * e por isso não enxerga a emenda; aqui a linha sai como o olho a lê.
 */
function corridoDoPdf(buf: Buffer): string {
  return textoDoPdf(buf).replace(/\n/g, '')
}

describe('a peneira de texto', () => {
  it('troca o que tem equivalente e apaga o que não tem', () => {
    expect(paraPdf('Eu + sou → Eu sou professor')).toBe('Eu + sou -> Eu sou professor')
    expect(paraPdf('frase — outra')).toBe('frase - outra')
    expect(paraPdf('aspas “assim” e reticências…')).toBe('aspas "assim" e reticências...')
    expect(paraPdf('Olá 👋 tudo bem')).toBe('Olá tudo bem')
    expect(paraPdf('🇧🇷 LinguaKit')).toBe('LinguaKit')
    expect(paraPdf('ação, coração, até, três')).toBe('ação, coração, até, três')
  })

  it('não toca no que a Helvetica desenha bem', () => {
    // O ponto médio é Latin-1 e o conteúdo o usa: "He·She + is". Trocá-lo
    // por hífen reescrevia a gramática e o rodapé ("by Marcos - site").
    expect(paraPdf('He·She + is')).toBe('He·She + is')
    expect(paraPdf('by Marcos · linguakit.com.br')).toBe('by Marcos · linguakit.com.br')
    expect(paraPdf('«citação»')).toBe('«citação»')
  })

  it('não parte um emoji ao meio, deixando metade para trás', () => {
    // Um par substituto tem duas unidades de código. Uma expressão sem o
    // modificador `u` apagaria uma e deixaria a outra virar lixo no papel.
    for (const s of ['a🎯b', 'a👋b', 'a🇧🇷b', 'a👨‍👩‍👧b']) {
      expect([...paraPdf(s)].every(c => c.charCodeAt(0) < 256), s).toBe(true)
    }
  })

  it('não come o espaço nem a quebra das bordas', () => {
    /*
     * A peneira roda UMA VEZ POR PEDAÇO de texto, e pedaço nenhum sabe o que
     * vem antes ou depois dele: `<T>{p.errado} {m.wrong}</T>` tem TRÊS
     * filhos, e o do meio é um espaço sozinho. Um `.trim()` no fim da
     * função o apagava inteiro, e o papel saiu "Errado:I have 30 years.".
     */
    expect(paraPdf(' ')).toBe(' ')
    expect(paraPdf('\n')).toBe('\n')
    expect(paraPdf(' · ')).toBe(' · ')
    expect(paraPdf('Errado: ')).toBe('Errado: ')
    expect(paraPdf(' frases para consultar')).toBe(' frases para consultar')
    // E o buraco do emoji continua fechado, que é o motivo de a limpeza
    // existir: ela só mexe no espaço que ficou órfão do que saiu.
    expect(paraPdf('Olá 👋 tudo bem')).toBe('Olá tudo bem')
    expect(paraPdf('Olá 👋, tudo bem')).toBe('Olá, tudo bem')
  })

  it('peneira também o que `render` devolve', () => {
    /*
     * `render` existe porque o número da página só é conhecido na hora de
     * desenhar. O que ele devolve ia direto para o papel sem passar pela
     * peneira: o rodapé saiu "LinguaKit  A1 · Hello & Goodbye", com dois
     * espaços onde o travessão tinha sido.
     */
    const com = T({ render: () => 'LinguaKit — A1 (p. 1 de 2)' }) as ReactElement<{
      render: (d: never) => unknown
    }>
    expect(com.props.render(undefined as never)).toBe('LinguaKit - A1 (p. 1 de 2)')

    /*
     * E a chave NÃO PODE EXISTIR quando não há `render`: o layout decide o
     * que é nó dinâmico com `'render' in node.props`, e um
     * `render={undefined}` fazia TODO `<T>` do documento virar nó dinâmico.
     */
    const sem = T({ children: 'x' }) as ReactElement<object>
    expect('render' in sem.props).toBe(false)
  })

  it('nenhum texto do modelo escapa da peneira', () => {
    // `<Text>` cru é o jeito de perder a seta sem ninguém notar: tem de ser
    // `<T>`, que peneira. Ver lib/pdf-texto.tsx.
    for (const f of ['lib/pdf-template.tsx', 'lib/pdf-kit.tsx']) {
      const fonte = semComentarios(readFileSync(join(__dirname, '..', f), 'utf8'))
      expect(fonte, f).not.toMatch(/<Text[\s>]/)
    }
  })
})

describe('a unidade em papel', () => {
  it('sai sem nenhum caractere que a Helvetica engole', async () => {
    const mod = EN_MODULES[0]
    const buf = await renderToBuffer(createElement(UnitPDF, {
      mod, unit: mod.units[0], unitIndex: 0, course: 'en',
    }) as never)
    const papel = textoDoPdf(buf)

    // Byte de controle é o que ✓ e ✗ viravam: invisível no papel.
    expect(papel).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/)
    expect(papel).not.toMatch(/[Ā-￿]/)
  }, 60000)

  it('a seta da gramática chega ao papel, virada em ->', async () => {
    /*
     * A prova positiva, e por isso ela é própria.
     *
     * Caractere descartado não deixa rastro: um teste que só proibisse
     * caractere estranho passaria com a folha inteira sem as setas. Aqui se
     * pega uma unidade cuja estrutura TEM seta e se exige o texto completo,
     * já convertido, do outro lado.
     */
    const achado = EN_MODULES.flatMap(mod => mod.units.map(unit => ({ mod, unit })))
      .find(({ unit }) => unit.grammar.structure.includes('\u2192'))
    expect(achado, 'nenhuma unidade com seta na estrutura').toBeTruthy()

    const { mod, unit } = achado!
    const papel = textoDoPdf(await renderToBuffer(createElement(UnitPDF, {
      mod, unit, unitIndex: mod.units.indexOf(unit), course: 'en',
    }) as never))
    expect(papel).toContain(paraPdf(unit.grammar.structure))
    expect(paraPdf(unit.grammar.structure)).toContain('->')
    // E a estrutura chega INTEIRA, com o ponto médio que o conteúdo usa.
    if (unit.grammar.structure.includes('·')) expect(papel).toContain('·')
  }, 60000)

  it('não cola uma palavra na outra onde o texto tem mais de um pedaço', async () => {
    /*
     * Três lugares do modelo montam uma linha com vários pedaços de texto, e
     * é na emenda que o espaço se perdia — sem erro nenhum, só no papel.
     * O fluxo do PDF mostrava a prova: entre o desenho de "Errado:" e o da
     * frase vinha `1 0 0 1 32.004 0 cm`, a largura exata de "Errado:" em
     * Helvetica-Bold 9 e nada mais.
     */
    const mod = EN_MODULES[0]
    const papel = corridoDoPdf(await renderToBuffer(createElement(UnitPDF, {
      mod, unit: mod.units[0], unitIndex: 0, course: 'en',
    }) as never))

    const erro = mod.units[0].commonMistakes![0]
    expect(papel).toContain(`Errado: ${paraPdf(erro.wrong)}`)
    expect(papel).toContain(`Certo: ${paraPdf(erro.correct)}`)
    expect(papel).toContain(`${mod.label} · ${mod.name} · Unidade 1 de ${mod.units.length}`)
    // O rodapé vem de `render`, e o travessão dele sumia no papel.
    expect(papel).toContain(`LinguaKit - ${mod.label} · ${mod.units[0].title} (p. 1 de`)
  }, 60000)

  it('fala com o aluno no idioma dele, nos dois cursos', async () => {
    const en = await renderToBuffer(createElement(UnitPDF, {
      mod: EN_MODULES[0], unit: EN_MODULES[0].units[0], unitIndex: 0, course: 'en',
    }) as never)
    const pt = await renderToBuffer(createElement(UnitPDF, {
      mod: MODULES[0], unit: MODULES[0].units[0], unitIndex: 0, course: 'pt',
    }) as never)

    // Sem diferenciar maiúscula: os rótulos de seção saem em caixa alta
    // pelo `textTransform` do estilo, e isso é decisão de forma, não de
    // idioma — que é o que este teste mede.
    const tem = (papel: string, t: string) =>
      expect(papel.toLowerCase(), t).toContain(t.toLowerCase())

    // Curso de inglês: quem lê é brasileiro.
    const papelEn = textoDoPdf(en)
    for (const t of ['Objetivos', 'Vocabulário', 'Gramática', 'Diálogo', 'Exercícios', 'Unidade 1 de']) {
      tem(papelEn, t)
    }
    expect(papelEn.toLowerCase()).not.toContain('learning objectives')

    // Curso de português: quem lê é estrangeiro.
    const papelPt = textoDoPdf(pt)
    for (const t of ['Learning objectives', 'Vocabulary', 'Grammar', 'Dialogue', 'Exercises', 'Unit 1 of']) {
      tem(papelPt, t)
    }
    expect(papelPt.toLowerCase()).not.toContain('objetivos desta unidade')
  }, 60000)

  it('não leva a dica escrita para o professor', async () => {
    // "Remind students that..." é recado de quem dá aula, e este arquivo é
    // baixado de dentro da lição do aluno.
    const mod = MODULES[0]
    const unit = mod.units.find(u => u.teacherTip)!
    expect(unit.teacherTip).toBeTruthy()
    const papel = textoDoPdf(await renderToBuffer(createElement(UnitPDF, {
      mod, unit, unitIndex: 0, course: 'pt',
    }) as never))
    expect(papel).not.toContain(paraPdf(unit.teacherTip!).slice(0, 40))
  }, 60000)

  it('numera as páginas pelo que existe, e não por um número cravado', async () => {
    const mod = EN_MODULES[0]
    const buf = await renderToBuffer(createElement(UnitPDF, {
      mod, unit: mod.units[0], unitIndex: 0, course: 'en',
    }) as never)
    const papel = textoDoPdf(buf)
    const paginas = (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length
    // O rodapé dizia "(p. 1)" e "(p. 2)" na mão: bastava o conteúdo crescer
    // uma linha para a página 3 se chamar "p. 2".
    expect(papel).toContain(`de ${paginas})`)
    expect(papel).toContain('p. 1 de')
    expect(papel).toContain(`p. ${paginas} de ${paginas}`)
  }, 60000)
})

describe('o kit de bolso em papel', () => {
  const trilha = TRILHAS.find(t => t.id === 'viagem')!

  it('entrega as cinquenta frases, sem repetir e sem perder nenhuma', async () => {
    const grupos = frasesDoKit(trilha)
    const frases = grupos.flatMap(g => g.frases)
    expect(frases.length).toBe(TAMANHO_DO_KIT)
    expect(new Set(frases.map(f => f.en.toLowerCase())).size).toBe(TAMANHO_DO_KIT)

    const papel = textoDoPdf(await renderToBuffer(createElement(KitDeBolsoPDF, {
      trilha: trilha.nome, promessa: trilha.promessa, grupos,
    }) as never))
    for (const f of frases) {
      expect(papel, f.en).toContain(paraPdf(f.en).slice(0, 24))
    }
    expect(papel).not.toMatch(/[Ā-￿]/)
  }, 60000)

  it('a capa diz a promessa numa linha e a conta na outra', async () => {
    /*
     * A capa é `{promessa}{'\n'}{total} frases para…`: três pedaços, e os
     * dois primeiros eram apagados pela peneira. A promessa grudava no
     * número e o número na palavra: "…no mercado.50frases para consultar".
     */
    const grupos = frasesDoKit(trilha)
    const total = grupos.reduce((n, g) => n + g.frases.length, 0)
    const papel = corridoDoPdf(await renderToBuffer(createElement(KitDeBolsoPDF, {
      trilha: trilha.nome, promessa: trilha.promessa, grupos,
    }) as never))

    expect(papel).toContain(`${total} frases para consultar sem internet`)
    /*
     * A quebra em si NÃO DÁ para medir aqui: ela sai como um desenho vazio e
     * um salto de linha no fluxo, e o texto corrido não a enxerga — "…no
     * mercado.50 frases" continua emendado nesta leitura mesmo com a capa
     * certa. Quem guarda a quebra é `paraPdf('\n')`, na peneira acima.
     */
  }, 60000)

  it('completa o limite mesmo quando a trilha repete frases', () => {
    /*
     * As trilhas de hoje não repetem nada dentro do corte, então a ordem
     * errada — cortar em 50 e só depois tirar as repetidas — não tira
     * nenhuma frase de nenhum arquivo AGORA. Esta trilha de mentira é o que
     * mede a regra em vez do acaso do conteúdo: com dez repetidas no começo,
     * a ordem antiga entregava 40 onde prometia 50.
     */
    const frase = (n: number): Frase => ({ en: `Phrase number ${n}`, pt: `Frase ${n}` })
    const repetidas = Array.from({ length: 10 }, () => frase(1))
    const unicas = Array.from({ length: 60 }, (_, i) => frase(i + 100))

    const falsa: Trilha = {
      id: 'viagem', nome: 'Falsa', promessa: '', emoji: '', tom: 'a1',
      ritmo: '', disponivel: true,
      modulos: [{
        id: 'm1', numero: 1, nome: 'M1', consegue: '', emoji: '',
        licoes: [{
          id: 'l1', titulo: '', consegue: '', minutos: 1,
          blocos: [{ tipo: 'frases', frases: [...repetidas, ...unicas] }],
        }],
      }],
    }

    const total = frasesDoKit(falsa).reduce((n, g) => n + g.frases.length, 0)
    expect(total).toBe(TAMANHO_DO_KIT)
  })

  it('deixa um grupo grande virar a página em vez de ser cortado', () => {
    // `wrap={false}` no grupo inteiro corta o que passa da A5, calado. Fica
    // só no cartão de cada frase, que é curto e cabe sempre.
    // Sem a prosa: o comentário que EXPLICA a retirada cita `wrap={false}`,
    // e um teste que lê prosa não mede código. Ver tests/sem-comentarios.ts.
    const fonte = semComentarios(readFileSync(join(__dirname, '..', 'lib/pdf-kit.tsx'), 'utf8'))
    const grupo = fonte.slice(fonte.indexOf('{grupos.map('), fonte.indexOf('{grupo.frases.map('))
    expect(grupo).not.toContain('wrap={false}')
    expect(fonte.slice(fonte.indexOf('{grupo.frases.map('))).toContain('wrap={false}')
  })
})

/**
 * O checklist da chegada no papel.
 *
 * Mede o que a folha DIZ depois de passar pela peneira da Helvetica, porque é
 * uma folha para imprimir: o erro aqui é de tinta, e ninguém relê um PDF que
 * já saiu da impressora.
 */
describe('o checklist da chegada em papel', () => {
  it('diz as dez tarefas, a frase de cada uma e o aviso de que a regra muda', async () => {
    const papel = textoDoPdf(await renderToBuffer(createElement(ChecklistDaChegadaPDF) as never))

    for (const item of ITENS_DA_CHEGADA) {
      expect(papel, item.id).toContain(paraPdf(item.tarefa))
      expect(papel, item.frase).toContain(paraPdf(item.frase).slice(0, 24))
      if (item.varia) expect(papel, `varia ${item.id}`).toContain(paraPdf(item.varia).slice(0, 30))
      if (item.anote) expect(papel, `anote ${item.id}`).toContain(paraPdf(item.anote))
    }
    expect(papel).toContain(paraPdf(FRASE_DO_BALCAO).slice(0, 30))

    // Nada de fora do Latin-1 chegou ao papel como lixo.
    expect(papel).not.toMatch(/[Ā-￿]/)
  }, 60000)

  it('a capa conta as tarefas e manda confirmar na fonte', async () => {
    const papel = corridoDoPdf(await renderToBuffer(createElement(ChecklistDaChegadaPDF) as never))
    expect(papel).toContain(`${ITENS_DA_CHEGADA.length} tarefas na ordem`)
    expect(papel).toContain('confirme na fonte oficial')
  }, 60000)

  it('o aviso de cada item sai com o rótulo que diz o que ele é', async () => {
    // "Muda de país:" antes do texto. Sem o rótulo, o aviso vira uma
    // afirmação sobre o país — o oposto do que ele serve para dizer.
    const papel = textoDoPdf(await renderToBuffer(createElement(ChecklistDaChegadaPDF) as never))
    const comVaria = ITENS_DA_CHEGADA.filter(i => i.varia).length
    expect(papel.split(paraPdf('Muda de país:')).length - 1).toBe(comVaria)
  }, 60000)
})

describe('o cache dos PDFs', () => {
  it('é privado: o conteúdo é pago e a rota cobra isso', () => {
    for (const r of [
      'app/api/pdf/en/[mod]/[unit]/route.ts',
      'app/api/pdf/pt/[mod]/[unit]/route.ts',
      'app/api/pdf/trilha/[trilha]/route.ts',
    ]) {
      const fonte = semComentarios(readFileSync(join(__dirname, '..', r), 'utf8'))
      expect(fonte, r).toContain("'Cache-Control': 'private, max-age=3600'")
      // `public` num arquivo do plano pago seria servido a quem levou 402.
      expect(fonte, r).not.toMatch(/Cache-Control':\s*'public/)
    }
  })
})
