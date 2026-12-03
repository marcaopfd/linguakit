import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

/**
 * O conteúdo pago não pode voltar para o navegador.
 *
 * O QUE ACONTECEU: `components/TrilhasHome.tsx` é um componente de cliente e
 * importava `TRILHAS` de `lib/trilhas`. O Next empacota o que um componente
 * de cliente importa, então as dezoito pastas de trilha — cada frase, cada
 * armadilha, cada exercício com gabarito — iam num chunk de 129 KB servido
 * em `/learn/<id>`, a primeira tela de TODO aluno, pagante ou não. O mesmo
 * valia para as seis simulações (via `simulador.tsx`) e para as quarenta
 * aulas de música (via a lista). O cadeado estava na tela; o conteúdo, na
 * mão de quem abrisse o DevTools.
 *
 * `import 'server-only'` já quebra o build se isso voltar, e é a defesa de
 * verdade. Este teste existe para falhar ANTES, em treze segundos em vez de
 * num build de dois minutos, e principalmente para dizer POR QUE falhou —
 * um erro de Turbopack sobre "Pages Router" não conta esta história a
 * ninguém.
 *
 * Ele lê o código, não o bundle: não há build aqui. Isso o torna rápido e
 * um pouco otimista — ele pega o `import` direto, que é como o vazamento
 * nasceu das três vezes. A prova final continua sendo `grep` no
 * `.next/static` depois de um build.
 */

/** Os módulos que carregam conteúdo pago. Nenhum pode ser importado do cliente. */
const SO_NO_SERVIDOR = [
  '@/lib/trilhas',
  '@/lib/trilhas/simulacoes',
  '@/lib/trilhas/kit',
  '@/lib/musicas',
  '@/lib/numeros',
]

function arquivosDe(dir: string): string[] {
  const achados: string[] = []
  for (const nome of readdirSync(dir)) {
    if (nome === 'node_modules' || nome === '.next') continue
    const caminho = join(dir, nome)
    if (statSync(caminho).isDirectory()) achados.push(...arquivosDe(caminho))
    else if (/\.tsx?$/.test(nome)) achados.push(caminho)
  }
  return achados
}

const raiz = process.cwd()
const fontes = [...arquivosDe(join(raiz, 'app')), ...arquivosDe(join(raiz, 'components'))]

const doCliente = fontes
  .map(caminho => ({ caminho, texto: readFileSync(caminho, 'utf-8') }))
  .filter(f => /^\s*['"]use client['"]/m.test(f.texto))

describe('nenhum componente de cliente importa conteúdo pago', () => {
  it('existem componentes de cliente para conferir', () => {
    // Sem isto, um erro na varredura faria o teste passar vazio — que é a
    // pior forma de um teste de segurança falhar.
    expect(doCliente.length).toBeGreaterThan(10)
  })

  for (const modulo of SO_NO_SERVIDOR) {
    it(`ninguém importa ${modulo}`, () => {
      // Só o caminho exato: `@/lib/trilhas/resumo` e
      // `@/lib/trilhas/simulacoes-regras` são as versões de vitrine, feitas
      // justamente para o cliente, e têm de continuar passando.
      const agulha = new RegExp(`from\\s+['"]${modulo.replace(/\//g, '\\/')}['"]`)
      const culpados = doCliente.filter(f => agulha.test(f.texto)).map(f => f.caminho.replace(raiz + '/', ''))
      expect(culpados, `${modulo} importado de componente de cliente`).toEqual([])
    })
  }
})

describe('os módulos pagos estão marcados como de servidor', () => {
  // A marca é o que o build confere. Se alguém a tirar para "resolver" um
  // erro de import, o portão some sem barulho — e este teste é o barulho.
  for (const arquivo of [
    'lib/trilhas/index.ts',
    'lib/trilhas/simulacoes.ts',
    'lib/musicas/index.ts',
    'lib/numeros.ts',
  ]) {
    it(`${arquivo} tem import 'server-only'`, () => {
      const texto = readFileSync(join(raiz, arquivo), 'utf-8')
      expect(texto).toMatch(/^import ['"]server-only['"]/m)
    })
  }
})

/**
 * Sem os comentários.
 *
 * A primeira versão deste teste leu o arquivo inteiro e acusou
 * `lib/musicas/resumo.ts` de expor `perguntas` — a palavra estava no
 * comentário que EXPLICA por que as perguntas não entram ali. Teste que lê
 * prosa não mede código.
 */
function semComentarios(texto: string): string {
  return texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

describe('a vitrine não carrega o que se paga para ler', () => {
  it('o resumo da trilha não traz os blocos da lição', () => {
    // `blocos` é onde moram as frases, os exercícios e os gabaritos. Se o
    // tipo da vitrine voltar a ter esse campo, a vitrine virou o produto.
    const codigo = semComentarios(readFileSync(join(raiz, 'lib/trilhas/resumo.ts'), 'utf-8'))
    expect(codigo).not.toMatch(/\bblocos\b/)
  })

  it('o resumo da música não traz perguntas nem vocabulário', () => {
    const codigo = semComentarios(readFileSync(join(raiz, 'lib/musicas/resumo.ts'), 'utf-8'))
    expect(codigo).not.toMatch(/\bperguntas\b|\bvocabulario\b|\btarefas\b/)
  })
})
