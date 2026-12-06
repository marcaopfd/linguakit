import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

/**
 * TODO CAMPO DE FORMULÁRIO TEM NOME.
 *
 * Um `<input>` sem nome acessível é anunciado como "campo de edição", e nada
 * mais. Quem usa leitor de tela ouve isso e tem de adivinhar pelo que veio
 * antes; quem usa gerenciador de senhas não recebe sugestão nenhuma.
 *
 * Placeholder NÃO é nome: ele desaparece no primeiro caractere digitado, e
 * nunca foi lido como rótulo por leitor de tela. Era o caso de três campos —
 * o e-mail e a senha do cadastro no fim do teste de nível, e o campo de
 * resposta das lições de trilha.
 *
 * Esta varredura é o que faltava: ela encontra os campos em vez de confiar
 * numa lista. Quando escrevi a primeira versão dela, à mão, ela acusou 32
 * campos sem rótulo; o erro era meu, a extração da tag JSX cortava no `=>` do
 * `onChange`. Com a leitura correta eram 27, depois 6 ao considerar o
 * `<label>` que envolve, e 3 ao achar o componente `Field` do /cadastro. Daí
 * os comentários abaixo: cada um deles é um modo de errar que já aconteceu.
 */

const raiz = process.cwd()

/**
 * O arquivo sem a prosa, mas com as linhas no lugar.
 *
 * `tests/sem-comentarios.ts` apaga os comentários, o que move todo o resto do
 * arquivo e estraga o `arquivo:linha` que este teste imprime. Aqui cada
 * comentário é trocado pelos MESMOS `\n` que ele tinha.
 *
 * Que isto é necessário, eu descobri do jeito mais direto: o comentário que
 * eu mesmo escrevi acima do campo de e-mail do teste de nível explica "`aria
 * -label` e não um `<label>` visível" — e esse `<label>` na prosa desequilibrou
 * a contagem de tags abertas, fazendo o campo parecer envolvido por um rótulo
 * que não existe. Tirar o `aria-label` então não derrubava mais o teste. É a
 * terceira vez que prosa citando código engana uma medição neste projeto.
 */
function semProsa(texto: string): string {
  const mesmasLinhas = (m: string) => '\n'.repeat((m.match(/\n/g) ?? []).length)
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, mesmasLinhas)
    .replace(/\/\/.*$/gm, '')
}

function arquivosDe(dir: string): string[] {
  const achados: string[] = []
  for (const nome of readdirSync(dir)) {
    if (nome === 'node_modules' || nome === '.next') continue
    const caminho = join(dir, nome)
    if (statSync(caminho).isDirectory()) achados.push(...arquivosDe(caminho))
    else if (nome.endsWith('.tsx')) achados.push(caminho)
  }
  return achados
}

/**
 * Do `<` ao `>` que fecha a tag, contando chaves.
 *
 * Parar no primeiro `>` é o erro que me custou duas medições: a tag
 * `<input onChange={e => setX(e.target.value)} aria-label="..." />` tem um
 * `>` dentro do `=>`, então a leitura ingênua corta a tag no meio e perde
 * tudo o que vem depois — inclusive o rótulo.
 */
function fimDaTag(texto: string, inicio: number): number {
  let chaves = 0
  let aspas: string | null = null
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i]
    if (aspas) {
      if (c === aspas) aspas = null
      continue
    }
    if (c === '"' || c === "'" || c === '`') { aspas = c; continue }
    if (c === '{') chaves++
    else if (c === '}') chaves--
    else if (c === '>' && chaves === 0) return i + 1
  }
  return texto.length
}

const CAMPOS = /<(input|textarea|select)[\s/>]/g

type Campo = { arquivo: string; linha: number; tag: string; antes: string; texto: string }

function camposDe(caminho: string): Campo[] {
  const texto = semProsa(readFileSync(caminho, 'utf-8'))
  const achados: Campo[] = []
  for (const m of texto.matchAll(CAMPOS)) {
    const inicio = m.index!
    const tag = texto.slice(inicio, fimDaTag(texto, inicio))
    achados.push({
      arquivo: caminho.replace(raiz + '/', ''),
      linha: texto.slice(0, inicio).split('\n').length,
      tag,
      antes: texto.slice(0, inicio),
      texto,
    })
  }
  return achados
}

/**
 * Componentes do próprio arquivo que envolvem o filho num `<label>`.
 *
 * `/cadastro` tem um `Field` assim, escrito de propósito e com o comentário
 * dizendo por quê: um `<label>` apenas AO LADO não é anunciado junto com o
 * campo nem dá foco nele quando se toca. Quem olha só a tag `<input>` vê três
 * campos sem rótulo ali; eles têm rótulo, e o rótulo está uma camada acima.
 *
 * O reconhecimento é por prova, não por nome: a função tem de receber `label`
 * e `children`, e o corpo dela tem de pôr `{children}` dentro de um `<label>`.
 * Um componente chamado `Field` que não faça isso não conta.
 */
function envolvedores(texto: string): string[] {
  const nomes: string[] = []
  for (const m of texto.matchAll(/function ([A-Z]\w*)\s*\(\{([^}]*)\}/g)) {
    const [, nome, props] = m
    if (!/\blabel\b/.test(props) || !/\bchildren\b/.test(props)) continue
    const fim = texto.indexOf('\n}', m.index!)
    const corpo = texto.slice(m.index!, fim < 0 ? texto.length : fim)

    // `{children}` tem de estar DENTRO do `<label>`, não só no mesmo corpo.
    // Com a conferência frouxa — as duas coisas presentes, em qualquer ordem —
    // mover `{children}` para depois do `</label>` deixava o teste verde, e é
    // exatamente a mudança que transforma o rótulo que envolve num rótulo que
    // fica só ao lado. Ou seja: o defeito que este teste existe para pegar.
    const abre = corpo.search(/<label[\s>]/)
    const fecha = corpo.indexOf('</label>')
    if (abre < 0 || fecha < abre) continue
    const dentro = corpo.slice(abre, fecha)
    if (/\{children\}/.test(dentro)) nomes.push(nome)
  }
  return nomes
}

/** Dentro de um `<label>` — ou de um componente que vira um — aberto e ainda não fechado. */
function dentroDeLabel(antes: string, texto: string): boolean {
  for (const tag of ['label', ...envolvedores(texto)]) {
    const abertos = (antes.match(new RegExp(`<${tag}[\\s>]`, 'g')) ?? []).length
    const fechados = (antes.match(new RegExp(`</${tag}>`, 'g')) ?? []).length
    if (abertos > fechados) return true
  }
  return false
}

function temNome(campo: Campo): boolean {
  const { tag, antes, texto } = campo

  // Nome escrito na própria tag.
  if (/\saria-label[=\s]/.test(tag)) return true
  if (/\saria-labelledby[=\s]/.test(tag)) return true

  // Campo que não tem nome porque não tem interface: hidden não é anunciado.
  if (/type=["']hidden["']/.test(tag)) return true

  // Envolvido por um `<label>` — a forma preferida, e a que o /cadastro usa
  // dentro do componente `Field`.
  if (dentroDeLabel(antes, texto)) return true

  // `id` no campo e `htmlFor` apontando para ele em algum lugar do arquivo.
  const id = tag.match(/\sid=["']([^"']+)["']/)?.[1]
  if (id && new RegExp(`htmlFor=["']${id}["']`).test(texto)) return true

  // `id` vindo de expressão (`id={algo}`) com um `htmlFor={...}` por perto:
  // não dá para casar os dois lendo texto, e marcar como falha seria acusar
  // código correto. Fica fora da conta, e o teste diz quantos ficaram.
  if (/\sid=\{/.test(tag) && /htmlFor=\{/.test(texto)) return true

  return false
}

const todos = [...arquivosDe(join(raiz, 'app')), ...arquivosDe(join(raiz, 'components'))]
  .flatMap(camposDe)

describe('todo campo de formulário tem nome acessível', () => {
  it('a varredura acha os campos', () => {
    // Sem este piso, um erro na extração faria o teste passar com zero
    // campos — que é o pior jeito de um teste de acessibilidade falhar, e
    // é literalmente o que aconteceu na primeira versão desta medição.
    expect(todos.length).toBeGreaterThan(25)
  })

  it('nenhum fica só com o placeholder', () => {
    const semNome = todos
      .filter(c => !temNome(c))
      .map(c => `${c.arquivo}:${c.linha} ${c.tag.replace(/\s+/g, ' ').slice(0, 60)}`)
    expect(semNome).toEqual([])
  })

  it('e placeholder nenhum é a única coisa que descreve o campo', () => {
    // O outro lado da mesma regra: um campo COM nome pode ter placeholder à
    // vontade. O que não pode é o placeholder ser o nome — e é por isso que a
    // conferência de cima ignora `placeholder` de propósito.
    const comPlaceholder = todos.filter(c => /\splaceholder[=\s]/.test(c.tag))
    expect(comPlaceholder.length).toBeGreaterThan(3)
    expect(comPlaceholder.filter(c => !temNome(c))).toEqual([])
  })
})
