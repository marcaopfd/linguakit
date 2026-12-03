import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const raiz = join(__dirname, '..')
const ler = (p: string) => readFileSync(join(raiz, p), 'utf8')

/**
 * O contraste de cada par fundo/texto do app, nos DOIS temas.
 *
 * ─── Por que um teste, e não uma passada de olho ────────────────────────
 *
 * No tema escuro `--panel` e `--surface` são a MESMA cor (#1a1f17). Então
 * `background: var(--panel); color: var(--surface)` — que é o jeito natural
 * de escrever "branco sobre o painel" olhando só para o tema claro — produz
 * um elemento perfeito no claro e invisível no escuro. Eram nove, e o único
 * jeito de achar todos foi calcular.
 *
 * O mesmo vale ao contrário: `--on-panel` é claro nos dois temas, então um
 * botão que fica `--border` quando desligado perdia o rótulo no tema claro.
 *
 * Nenhum olho pega isso lendo diffs, e nenhum print pega: são dois temas,
 * duas dezenas de telas e estados que só existem durante um toque. O que
 * pega é a conta, e a conta cabe num teste.
 *
 * ─── O que ele não vê ───────────────────────────────────────────────────
 *
 * Só pares escritos no MESMO objeto de estilo, com um token de cor cada.
 * Fundo herdado do pai (a aba do painel, a barra de progresso do teste),
 * `color-mix`, `rgba` e cor vinda de variável de JavaScript ficam fora —
 * ou a conta seria um palpite. Os três que descobri assim estão consertados,
 * mas é honesto dizer que a rede tem buraco.
 */

/**
 * O código sem o que ele explica sobre si.
 *
 * Este projeto já foi mordido três vezes por um teste que passou — ou
 * falhou — lendo um comentário. Os comentários daqui são os piores
 * possíveis para isso: eles citam `!important`, `var(--x)22` e
 * `font-size: 14.5` literalmente, que são exatamente as coisas proibidas.
 */
const semComentarios = (fonte: string) => fonte
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

const css = semComentarios(ler('app/globals.css'))

function tema(bloco: string): Record<string, string> {
  const m: Record<string, string> = {}
  for (const achado of bloco.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{3,8})/gi)) {
    if (!(achado[1] in m)) m[achado[1]] = achado[2].toLowerCase()
  }
  return m
}
const dark = css.indexOf('@media (prefers-color-scheme: dark)')
const CLARO = tema(css.slice(0, dark))
const ESCURO = { ...CLARO, ...tema(css.slice(dark)) }

function luminancia(hex: string): number {
  const n = hex.slice(1)
  return [0, 2, 4]
    .map(i => parseInt(n.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((soma, c, i) => soma + [0.2126, 0.7152, 0.0722][i] * c, 0)
}

/** A razão de contraste da WCAG, de 1 (igual) a 21 (preto no branco). */
export function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (escuro + 0.05)
}

function arquivos(dir: string, achados: string[] = []): string[] {
  for (const nome of readdirSync(join(raiz, dir))) {
    if (nome === 'node_modules' || nome.startsWith('.')) continue
    const rel = `${dir}/${nome}`
    if (statSync(join(raiz, rel)).isDirectory()) arquivos(rel, achados)
    else if (/\.tsx?$/.test(nome)) achados.push(rel)
  }
  return achados
}

/** Divide por vírgulas de topo — fora de parênteses, chaves e aspas. */
function partes(s: string): string[] {
  const fora: string[] = []
  let nivel = 0, atual = '', aspas: string | null = null
  for (const c of s) {
    if (aspas) { atual += c; if (c === aspas) aspas = null; continue }
    if (c === '"' || c === "'" || c === '`') { aspas = c; atual += c; continue }
    if ('([{'.includes(c)) nivel++
    if (')]}'.includes(c)) nivel--
    if (c === ',' && nivel === 0) { fora.push(atual); atual = ''; continue }
    atual += c
  }
  fora.push(atual)
  return fora
}

function valorDe(ps: string[], chaves: string[]): string | undefined {
  for (const p of ps) {
    const m = p.match(/^\s*([A-Za-z]+)\s*:\s*([\s\S]+)$/)
    if (m && chaves.includes(m[1])) return m[2].trim()
  }
}

/**
 * `cond ? a : b` → os dois ramos. Qualquer outra coisa → ela mesma, duas
 * vezes. É o que permite casar o ramo do fundo com o ramo do texto: cruzar
 * todos com todos acusaria pares que nunca acontecem na tela.
 */
function ramos(expr: string): [string, string] {
  let nivel = 0, aspas: string | null = null
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i]
    if (aspas) { if (c === aspas) aspas = null; continue }
    if (c === '"' || c === "'" || c === '`') { aspas = c; continue }
    if ('([{'.includes(c)) nivel++
    if (')]}'.includes(c)) nivel--
    if (c === '?' && nivel === 0 && expr[i + 1] !== '.' && expr[i + 1] !== '?') {
      const resto = expr.slice(i + 1)
      let n = 0, q: string | null = null
      for (let j = 0; j < resto.length; j++) {
        const d = resto[j]
        if (q) { if (d === q) q = null; continue }
        if (d === '"' || d === "'" || d === '`') { q = d; continue }
        if ('([{'.includes(d)) n++
        if (')]}'.includes(d)) n--
        if (d === ':' && n === 0) return [resto.slice(0, j).trim(), resto.slice(j + 1).trim()]
      }
    }
  }
  return [expr, expr]
}

/** O token de cor de uma expressão, ou null quando não há exatamente um. */
function token(expr: string): string | null {
  // Alfa derruba a conta: color-mix e rgba podem ser o mesmo token com
  // opacidades diferentes, que é um par legítimo.
  if (/color-mix|rgba?\(/.test(expr)) return null
  const achados = [...expr.matchAll(/var\(--([a-z0-9-]+)\)/g)]
    .map(m => m[1])
    .filter(t => t in CLARO)
  return achados.length === 1 ? achados[0] : null
}

/** Objetos de estilo: de `{` até a `}` que fecha, com a linha de início. */
function objetos(fonte: string): { corpo: string; linha: number }[] {
  const fora: { corpo: string; linha: number }[] = []
  for (let i = 0; i < fonte.length; i++) {
    if (fonte[i] !== '{') continue
    let nivel = 0, j = i, aspas: string | null = null
    for (; j < fonte.length; j++) {
      const c = fonte[j]
      if (aspas) { if (c === aspas) aspas = null; continue }
      if (c === '"' || c === "'" || c === '`') { aspas = c; continue }
      if (c === '{') nivel++
      if (c === '}') { nivel--; if (nivel === 0) break }
    }
    const corpo = fonte.slice(i + 1, j)
    if (corpo.length < 4000 && /\bcolor\s*:/.test(corpo) && /\b(background|backgroundColor)\s*:/.test(corpo)) {
      fora.push({ corpo, linha: fonte.slice(0, i).split('\n').length })
    }
  }
  return fora
}

/**
 * O limite é 3:1, e não 4,5:1.
 *
 * 4,5 é o mínimo da WCAG para texto pequeno, e seria o alvo certo se isto
 * fosse uma auditoria de acessibilidade. Não é: é uma rede contra o par de
 * tokens que DESAPARECE num dos temas. 3:1 pega todos esses sem travar o
 * projeto em discussões de meio ponto sobre um rótulo de doze pixels —
 * essas moram no olho e na revisão, não aqui.
 */
const MINIMO = 3

describe('o contraste de fundo e texto, nos dois temas', () => {
  it('nenhum par de tokens desaparece', () => {
    const problemas: string[] = []
    for (const f of [...arquivos('app'), ...arquivos('components'), ...arquivos('lib')]) {
      // Sem comentários ANTES de dividir: um comentário em cima de
      // `background:` ficava no mesmo pedaço da vírgula, o pedaço deixava de
      // casar com "chave: valor", e o objeto inteiro saía da conta calado.
      // Foi o que aconteceu: a primeira versão deste teste passou porque
      // parou de ver os arquivos onde eu tinha acabado de escrever a
      // explicação do conserto.
      for (const { corpo, linha } of objetos(semComentarios(ler(f)))) {
        const ps = partes(corpo)
        const fundo = valorDe(ps, ['background', 'backgroundColor'])
        const texto = valorDe(ps, ['color'])
        if (!fundo || !texto) continue
        const [fA, fB] = ramos(fundo)
        const [tA, tB] = ramos(texto)
        for (const [bruto, corBruta] of [[fA, tA], [fB, tB]]) {
          const b = token(bruto), c = token(corBruta)
          if (!b || !c) continue
          for (const [nome, t] of [['claro', CLARO], ['escuro', ESCURO]] as const) {
            const r = contraste(t[b], t[c])
            if (r < MINIMO) {
              problemas.push(`${f}:${linha} — --${c} sobre --${b} dá ${r.toFixed(2)}:1 no tema ${nome}`)
            }
          }
        }
      }
    }
    expect([...new Set(problemas)].sort()).toEqual([])
  })

  it('--panel e --surface são a mesma cor no escuro, que é a origem de tudo', () => {
    // Se um dia deixarem de ser, este teste cai e o comentário de cada
    // conserto ("--surface é --panel no tema escuro") passa a estar errado.
    expect(ESCURO['panel']).toBe(ESCURO['surface'])
    expect(CLARO['panel']).not.toBe(CLARO['surface'])
  })

  it('os pares "on-" leem sobre a cor que nomeiam, nos dois temas', () => {
    for (const [fundo, texto] of [['panel', 'on-panel'], ['accent', 'on-accent'], ['red', 'on-red']]) {
      for (const [nome, t] of [['claro', CLARO], ['escuro', ESCURO]] as const) {
        expect(t[texto], `--${texto} não existe no tema ${nome}`).toBeTruthy()
        const r = contraste(t[fundo], t[texto])
        expect(r, `--${texto} sobre --${fundo} no tema ${nome}: ${r.toFixed(2)}:1`)
          .toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})

describe('o teclado e os valores de CSS que o navegador joga fora', () => {
  it('existe foco visível, porque vários botões pedem outline: none', () => {
    // Sem regra de :focus-visible, quem navega de Tab atravessa o curso
    // inteiro sem saber onde está — e este projeto escreve outline: 'none'
    // no inline em dezenas de campos e botões.
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:/)
    // E nenhum campo pode voltar a desligar o anel no inline: estilo inline
    // ganha de qualquer seletor, então um `outline: 'none'` ali derruba a
    // regra acima sem fazer barulho nenhum.
    const desligam = [...arquivos('app'), ...arquivos('components')]
      .filter(f => semComentarios(ler(f)).includes("outline: 'none'"))
    expect(desligam).toEqual([])
  })

  it('o botão desligado não depende de !important para ter rótulo', () => {
    // O !important vencia o inline — inclusive o verde e o vermelho da
    // resposta já conferida, que fica disabled justamente quando a cor é a
    // informação. Sem ele, a regra é só um padrão, e os quatro botões que
    // dependiam dela mudam a cor do rótulo junto com a do fundo.
    expect(css).toMatch(/button:disabled\s*\{\s*color:\s*var\(--ink3\);\s*\}/)
    expect(css).not.toContain('!important')
    for (const f of ['app/cadastro/page.tsx', 'app/entrar/page.tsx', 'app/login/page.tsx', 'app/test/page.tsx']) {
      // A cor do rótulo tem de ser uma expressão com --ink3 num dos ramos;
      // qual dos dois é indiferente, e varia de arquivo para arquivo.
      const condicional = [...semComentarios(ler(f)).matchAll(/color:\s*([^,\n]+)/g)]
        .map(m => m[1])
        .filter(v => v.includes('?') && v.includes('var(--ink3)'))
      expect(condicional.length, `${f}: nenhum rótulo de botão segue o estado`).toBeGreaterThan(0)
    }
  })

  it('nenhum tamanho de fonte sem unidade, e nenhum var() com alfa colado', () => {
    // `font-size: 14.5` e `var(--x)22` são declarações inválidas: o
    // navegador descarta a linha inteira, calado. Uma tirava o tamanho do
    // botão de assinar; a outra, o realce do cartão de curso escolhido.
    for (const f of [...arquivos('app'), ...arquivos('components')]) {
      const fonte = semComentarios(ler(f))
      expect(fonte, f).not.toMatch(/font-size:\s*\d+(\.\d+)?\s*;/)
      expect(fonte, f).not.toMatch(/var\(--[a-z0-9-]+\)[0-9a-f]{2}/)
    }
  })

  it('as fontes citadas no CSS são as que o layout carrega', () => {
    // 'DM Sans' e 'Fraunces' ficaram no CSS depois de uma troca de fontes.
    // Não quebravam nada — exceto para quem tivesse DM Sans instalada na
    // própria máquina, que via o site numa fonte que ninguém escolheu.
    const layout = ler('app/layout.tsx')
    for (const familia of [...css.matchAll(/font-family:\s*'([^']+)'/g)].map(m => m[1])) {
      expect(layout.replace(/_/g, ' '), `${familia} não é carregada em app/layout.tsx`)
        .toContain(familia)
    }
  })
})
