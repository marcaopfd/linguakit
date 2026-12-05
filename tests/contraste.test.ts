import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const raiz = join(__dirname, '..')
const ler = (p: string) => readFileSync(join(raiz, p), 'utf8')

/**
 * O trecho de CSS que começa num cabeçalho e acaba na chave que o fecha.
 *
 * Existe porque fatiar por `indexOf` do vizinho é frágil das duas pontas:
 * se o texto do vizinho muda um espaço, a fatia vai até o fim do arquivo e
 * o teste passa lendo regras que não são as dele.
 */
function bloco(css: string, cabecalho: string): string {
  const inicio = css.indexOf(cabecalho)
  if (inicio < 0) return ''
  let i = css.indexOf('{', inicio)
  if (i < 0) return ''
  let nivel = 0
  for (let j = i; j < css.length; j++) {
    if (css[j] === '{') nivel++
    else if (css[j] === '}' && --nivel === 0) return css.slice(inicio, j + 1)
  }
  return ''
}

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
    for (const f of ['app/cadastro/page.tsx', 'app/entrar/view.tsx', 'app/login/page.tsx', 'app/test/page.tsx']) {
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

describe('o celular, e o que o iOS faz quando ninguém pede', () => {
  it('todo campo de digitar tem 16px, senão o Safari dá zoom na página', () => {
    // Abaixo de 16px o Safari do iPhone amplia a página INTEIRA quando o
    // dedo entra no campo — no meio do cadastro, do login, do exercício de
    // escrever —, e voltar exige pinçar a tela. Os campos estavam entre
    // 11,5 e 15,5.
    expect(css).toMatch(/input[^{]*textarea[^{]*select\s*\{\s*font-size:\s*16px/)

    // E nenhum campo pode trazer tamanho no inline: inline ganha da regra.
    const comTamanho: string[] = []
    for (const f of [...arquivos('app'), ...arquivos('components')]) {
      const fonte = semComentarios(ler(f))
      for (const m of fonte.matchAll(/<(input|textarea)\b[\s\S]{0,700}?\/>/g)) {
        if (/type="(checkbox|radio)"/.test(m[0])) continue
        if (/fontSize:\s*[0-9.]+/.test(m[0])) comTamanho.push(`${f} — <${m[1]}>`)
      }
    }
    expect(comTamanho).toEqual([])
  })

  it('a altura da página é dvh, e não vh', () => {
    // No iOS, 100vh é a altura da janela COM a barra do navegador escondida
    // — ou seja, sempre maior do que a parte visível. Toda tela ganhava uma
    // rolagem que não leva a lugar nenhum e um pedaço escondido atrás da
    // barra de baixo. dvh é a altura de verdade, a cada momento.
    const culpados = [...arquivos('app'), ...arquivos('components')]
      .filter(f => semComentarios(ler(f)).includes("minHeight: '100vh'"))
    expect(culpados).toEqual([])
  })

  it('a tela cheia do iOS vem com as áreas seguras, que são o par dela', () => {
    // `statusBarStyle: 'black-translucent'` + `viewportFit: 'cover'` jogam a
    // página para debaixo do relógio e da barrinha de gesto. Sem
    // env(safe-area-inset-*), isso é um título debaixo do relógio.
    const layout = ler('app/layout.tsx')
    expect(layout).toContain("statusBarStyle: 'black-translucent'")
    expect(layout).toContain("viewportFit: 'cover'")

    const comInset = [...arquivos('app'), ...arquivos('components')]
      .filter(f => ler(f).includes('safe-area-inset'))
    // Os doze cabeçalhos do portal, as duas barras grudadas no topo, a barra
    // de baixo e o aviso de cookie.
    expect(comInset.length).toBeGreaterThanOrEqual(15)
    expect(ler('components/NavInferior.tsx')).toContain('safe-area-inset-bottom')
    expect(ler('components/PixelDoMeta.tsx')).toContain('safe-area-inset-bottom')
    // A barra fixa da home é a de cima: o entalhe come a faixa dela. A
    // afirmação é sobre o PADDING da barra, e não sobre o arquivo: o
    // --barra também cita safe-area-inset-top, e o teste passava à toa.
    expect(bloco(ler('app/estilos-home.tsx'), '.hm-topo {'))
      .toMatch(/padding:\s*calc\([^;]*safe-area-inset-top/)
  })

  it('TODA barra presa no topo soma a área segura, e não só a da home', () => {
    /*
     * A versão anterior deste teste nomeava `.hm-topo` e paramos aí — e a
     * barra da página de vendas, que é a única tela que um anúncio abre,
     * estava `position: fixed; top: 0` com `padding: .7rem` seco. Com
     * viewport-fit=cover isso é a marca e o botão de assinar atrás do
     * relógio e da câmera do iPhone.
     *
     * Então a regra deixa de ser uma lista de nomes e passa a ser a forma:
     * se a regra prende no topo, o padding de cima tem de contar o entalhe.
     */
    const fixasNoTopo: string[] = []
    for (const arquivo of ['app/estilos-home.tsx', 'app/ingles-para-morar-fora/estilos.tsx']) {
      const fonte = semComentarios(ler(arquivo))
      for (const achado of fonte.matchAll(/\.([a-z-]+)\s*\{/g)) {
        const regra = bloco(fonte, `.${achado[1]} {`)
        if (!/position:\s*fixed/.test(regra) || !/\btop:\s*0/.test(regra)) continue
        if (!/padding(-top)?:[^;]*safe-area-inset-top/.test(regra)) {
          fixasNoTopo.push(`${arquivo} .${achado[1]}`)
        }
      }
    }
    expect(fixasNoTopo, `${fixasNoTopo.length} barras presas no topo sem a área segura`).toEqual([])
    // E a rede tem de estar pegando alguma coisa: se o par de regex parar de
    // casar com qualquer barra, o teste vira decoração e passa sempre.
    expect(bloco(semComentarios(ler('app/ingles-para-morar-fora/estilos.tsx')), '.lp-topo {'))
      .toMatch(/padding:\s*calc\([^;]*safe-area-inset-top/)
  })

  it('o herói da home abre ABAIXO da barra fixa', () => {
    // A barra tem 63px num telefone (44 de alvo de toque + .6rem de cada
    // lado); o respiro da seção, 7vw, dá 26px a 375px. O Caramelo abria com
    // oito pixels da cabeça dentro do botão Entrar — e o fundo da barra é
    // transparente sobre o herói, então o cachorro aparecia POR DENTRO dele.
    const css = ler('app/estilos-home.tsx')
    expect(css).toMatch(/--barra:\s*calc\(44px[^;]*safe-area-inset-top/)
    expect(css).toMatch(/\.hm-primeira\s*\{\s*padding-top:\s*max\([^}]*var\(--barra\)/)
    // E a primeira seção tem de USAR a classe, senão a regra é decoração.
    expect(semComentarios(ler('app/page.tsx'))).toContain('hm-secao hm-primeira')
  })

  it('o trilho da landing continua alcançável onde ele não anda', () => {
    // O trilho só ANDA com linha de tempo de rolagem E movimento liberado.
    // Sem uma das duas — Safari e Firefox de computador, ou quem pediu menos
    // movimento — ele ficava parado dentro de um contêiner que recorta: a
    // 1280px apareciam 4 dos 18 cartões, e os outros 14 não existiam.
    const css = ler('app/ingles-para-morar-fora/estilos.tsx')
    // Os blocos saem por CONTAGEM DE CHAVES, e não cortados no texto do
    // vizinho: a primeira versão deste teste terminava a fatia num
    // `indexOf` que não casava, levava a fatia até o fim do arquivo e
    // passava lendo as regras do celular — que são outras.
    const reservas = [
      bloco(css, '@supports not (animation-timeline: view())'),
      bloco(css, '@media (prefers-reduced-motion: reduce) and (min-width: 900px)'),
    ]
    for (const [i, bloco] of reservas.entries()) {
      expect(bloco.length, `reserva ${i}`).toBeGreaterThan(0)
      expect(bloco, `reserva ${i}`).toMatch(/\.lp-trilho-sticky\s*\{\s*overflow:\s*visible/)
      expect(bloco, `reserva ${i}`).toMatch(/\.lp-trilho\s*\{[^}]*overflow-x:\s*auto/)
      // A régua mede a rolagem da PÁGINA: parada, ela mentiria.
      expect(bloco, `reserva ${i}`).toMatch(/\.lp-trilho-regua\s*\{\s*display:\s*none/)
    }
  })

  it('nenhum pedido de rede fica sem rede de segurança', () => {
    // Internet caindo no meio, ou servidor devolvendo HTML de erro em vez de
    // JSON: sem try o fetch (ou o .json()) estourava sem ninguém pegar, e a
    // pessoa ficava olhando um botão "Entrando..." que nunca voltava.
    for (const f of [
      'app/entrar/view.tsx', 'app/login/page.tsx',
      'app/cadastro/page.tsx', 'app/test/page.tsx',
    ]) {
      const fonte = semComentarios(ler(f))
      for (const m of fonte.matchAll(/await fetch\(/g)) {
        const antes = fonte.slice(0, m.index)
        const tries = (antes.match(/\btry\s*\{/g) ?? []).length
        const catches = (antes.match(/\}\s*catch\b/g) ?? []).length
        expect(tries, `${f}: fetch fora de try`).toBeGreaterThan(catches)
      }
    }
  })

  it('o /test deixa tentar de novo quando o resultado não salva', () => {
    // Quarenta questões respondidas, a rede falha, e a única saída oferecida
    // era copiar um código à mão. O pedido é idempotente: o servidor refaz a
    // conta a partir das mesmas respostas, que seguem na tela.
    const teste = semComentarios(ler('app/test/page.tsx'))
    expect(teste).toContain("saveStatus === 'fail'")
    expect(teste).toContain('void saveResult(studentName)')
    expect(teste).toContain('Tentar salvar de novo')
  })
})

describe('o anel de foco do teclado, que tem de se ver em qualquer fundo', () => {
  /**
   * UM ANEL DE UMA COR SÓ NÃO EXISTE NESTE PROJETO.
   *
   * O anel era 2px de --ink, com uma segunda regra para quem estivesse
   * sobre painel escuro — pendurada num atributo, `[data-sobre-painel]`,
   * que não aparece em nenhum outro lugar do código. Ela nunca valeu, e o
   * resultado é que no tema claro, sobre --panel, o anel dava 1,02:1: ele
   * era desenhado e não se via. Sobre painel escuro está o voltar de toda
   * tela do curso, o assinar e o entrar.
   *
   * Uma cor só não salva, e a conta mostra por quê: no MESMO tema o fundo
   * pode ser claro (--surface, --accent) ou escuro (--panel). Daí os dois
   * anéis, um dentro do outro, em cores que são opostas nos dois temas.
   */
  const FUNDOS = ['surface', 'cream', 'panel', 'accent', 'accent-soft', 'ok-bg', 'bad-bg', 'green', 'red', 'gold']

  it('em cada fundo, um dos dois anéis passa de 3:1', () => {
    const cegos: string[] = []
    for (const [nome, t] of [['claro', CLARO], ['escuro', ESCURO]] as const) {
      for (const fundo of FUNDOS) {
        const cor = t[fundo]
        if (!cor) continue
        const deFora = contraste(t.ink, cor)
        const deDentro = contraste(t.cream, cor)
        if (Math.max(deFora, deDentro) < 3) {
          cegos.push(`${nome}/--${fundo}: --ink ${deFora.toFixed(2)}:1, --cream ${deDentro.toFixed(2)}:1`)
        }
      }
    }
    expect(cegos, `\n${cegos.join('\n')}\n`).toEqual([])
  })

  it('e um anel SÓ de --ink seria cego — é por isso que são dois', () => {
    // A medição que motivou a troca, guardada como teste para que ninguém
    // "simplifique" de volta para uma cor só: no tema claro o --ink sobre
    // o painel escuro é indistinguível do painel.
    expect(contraste(CLARO.ink, CLARO.panel)).toBeLessThan(1.1)
    expect(contraste(CLARO.cream, CLARO.panel)).toBeGreaterThan(10)
  })

  it('a regra desenha os dois anéis, e o atributo morto não voltou', () => {
    const regra = bloco(css, ':focus-visible {')
    expect(regra).toMatch(/outline:\s*2px solid var\(--ink\)/)
    expect(regra).toMatch(/box-shadow:\s*0 0 0 2px var\(--cream\)/)
    // O atributo não existia em lugar nenhum do projeto: a regra que
    // dependia dele era enfeite. Se alguém a trouxer de volta, tem de
    // trazer o atributo também — e aí este teste muda de forma.
    const todos = [...arquivos('app'), ...arquivos('components')].map(f => semComentarios(ler(f)))
    expect(css.includes('data-sobre-painel')).toBe(false)
    expect(todos.some(f => f.includes('data-sobre-painel'))).toBe(false)
  })

  it('o anel não tenta reescrever o arredondado do botão', () => {
    /*
     * `border-radius: inherit` estava nessa regra para o anel seguir a
     * forma do elemento, e MEDIDO no navegador ele nunca fez nada: a regra
     * é `:where()`, de especificidade zero, então o raio do próprio
     * elemento ganha sempre. Numa pílula da home (999px) e num botão de
     * lição (8px no inline) o raio ficou igual com o foco aceso.
     *
     * Quem segue a forma de verdade é o box-shadow, que lê o raio real.
     */
    expect(bloco(css, ':focus-visible {')).not.toContain('border-radius: inherit')
  })

  it('a gaveta da unidade não perde o foco quando o pai renderiza de novo', () => {
    /*
     * MEDIDO no produto, com a busca de progresso atrasada: a pessoa abria
     * a gaveta, andava com o Tab até "Praticar esta unit →", o progresso
     * chegava do servidor, e o foco voltava sozinho para a moldura da
     * gaveta. O efeito que prende o foco tem `onClose` na lista de
     * dependências; escrito como função nova a cada render, qualquer
     * renderização do pai desmontava e remontava esse efeito.
     */
    const fonte = semComentarios(ler('components/UnitPath.tsx'))
    expect(fonte).toContain('const fechar = useCallback(() => setOpen(null), [])')
    expect(fonte).toContain('onClose={fechar}')
    // E a seta não pode voltar: é ela que fazia a função ser nova.
    expect(fonte).not.toContain('onClose={() => setOpen(null)}')
    // A dependência continua sendo o que torna o conserto necessário.
    expect(fonte).toMatch(/\}, \[onClose\]\)/)
  })
})

describe('o branco com alfa sobre o painel escuro', () => {
  /**
   * O PADRÃO DE TEXTO MAIS USADO DO PROJETO, E O MAIS FÁCIL DE ERRAR.
   *
   * Cinquenta e seis lugares escrevem `color: 'rgba(255,255,255,.N)'` em
   * cima de `background: var(--panel)` — e `--panel` é escuro NOS DOIS
   * TEMAS, então a conta é uma só. O que varia é o alfa, escolhido a olho
   * exercício por exercício, e abaixo de .5 ele não passa de 4,5:1:
   *
   *   .40  3,80:1 no escuro   .50  5,12:1   .60  6,76:1
   *   .45  4,42:1 no escuro   .55  5,91:1   .65  7,76:1
   *
   * Nove estavam abaixo do piso, incluindo o link "← Painel" das duas
   * telas de curso e o rótulo do round da prática.
   */
  const piso = (fonte: number | null) => (fonte !== null && fonte <= 11 ? 0.55 : 0.5)

  const usos = [...arquivos('app'), ...arquivos('components')].flatMap(arquivo =>
    semComentarios(ler(arquivo)).split('\n').flatMap((linha, i) =>
      [...linha.matchAll(/color: 'rgba\(255,255,255,(\.\d+)\)'/g)].map(achado => {
        const fonte = /fontSize: ([\d.]+)/.exec(linha)
        return {
          onde: `${arquivo}:${i + 1}`,
          alfa: Number(`0${achado[1]}`),
          fonte: fonte ? Number(fonte[1]) : null,
          // Um numeral de 160px atrás do conteúdo, que não recebe toque, é
          // marca d'água: a WCAG não pede contraste de enfeite.
          enfeite: linha.includes("pointerEvents: 'none'") && !!fonte && Number(fonte[1]) >= 100,
        }
      }),
    ),
  )

  it('a rede está medindo o projeto inteiro, e não três linhas', () => {
    expect(usos.length).toBeGreaterThanOrEqual(50)
    expect(usos.filter(u => u.enfeite).length).toBe(3)
  })

  it('nenhum alfa fica abaixo do piso de leitura', () => {
    const fracos = usos
      .filter(u => !u.enfeite && u.alfa < piso(u.fonte))
      .map(u => `${u.onde}: alfa ${u.alfa} com fonte ${u.fonte}px (piso ${piso(u.fonte)})`)
    expect(fracos, `\n${fracos.join('\n')}\n`).toEqual([])
  })

  it('e o piso é o que a conta da WCAG pede, não um número bonito', () => {
    // Branco com alfa A sobre o painel: a cor resultante é a mistura, e é
    // ela que vai para a razão de contraste.
    const sobrePainel = (alfa: number, painel: string) => {
      const n = painel.slice(1)
      const misturado = [0, 2, 4]
        .map(i => parseInt(n.slice(i, i + 2), 16))
        .map(c => Math.round(255 * alfa + c * (1 - alfa)))
        .map(c => c.toString(16).padStart(2, '0'))
        .join('')
      return contraste(`#${misturado}`, painel)
    }
    // O pior dos dois temas é o escuro, porque o painel dele é mais claro.
    expect(sobrePainel(0.45, ESCURO.panel)).toBeLessThan(4.5)
    expect(sobrePainel(0.5, ESCURO.panel)).toBeGreaterThanOrEqual(4.5)
    expect(sobrePainel(0.55, ESCURO.panel)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('o tique do acerto, e o anel que o cobria', () => {
  const marca = () => {
    const fonte = ler('app/learn/[studentId]/praticar/[mod]/[unit]/view.tsx')
    const i = fonte.indexOf('function CorrectMark()')
    return fonte.slice(i, fonte.indexOf('\n}', i))
  }

  it('o traço é token, e não uma cor na pedra', () => {
    expect(marca()).toContain("stroke=\"var(--ok-ink)\"")
    // `#1f6b2e` dava 2,17:1 sobre --ok-bg no tema escuro.
    expect(marca()).not.toContain('#1f6b2e')
  })

  it('e a cor escolhida se vê sobre o fundo real da caixa de acerto', () => {
    // O fundo não é --surface nem --green: é --ok-bg, a cor da caixa que
    // envolve a resposta certa. Foi medir isso que mostrou que o tema
    // escuro estava pior do que a auditoria dizia.
    expect(contraste(CLARO['ok-ink'], CLARO['ok-bg'])).toBeGreaterThanOrEqual(4.5)
    expect(contraste(ESCURO['ok-ink'], ESCURO['ok-bg'])).toBeGreaterThanOrEqual(4.5)
  })

  it('o anel de comemoração é vazado, para não ser pintado atrás do glifo', () => {
    /*
     * O anel nasce em `scale(.75)` — MENOR que a caixa de 22px, ou seja
     * exatamente atrás do tique. Cheio de --green, ele derrubava o tique
     * para 1,13:1 no tema escuro durante os 0,6s da animação: o símbolo
     * desaparecia no instante em que a pessoa acerta.
     */
    expect(marca()).toContain("border: '2px solid var(--green)'")
    expect(marca()).toContain("background: 'transparent'")
    expect(marca()).not.toContain("background: 'var(--green)'")
    // A animação que faz o anel nascer pequeno continua sendo a razão.
    expect(css).toMatch(/@keyframes lk-ring\s*\{[^}]*scale\(\.75\)/)
  })
})
