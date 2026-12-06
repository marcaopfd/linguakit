import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { semComentarios } from './sem-comentarios'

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
 * nasceu das três vezes. A prova final é `grep` no `.next/static` depois de
 * um build.
 *
 * ESSA PROVA FOI RODADA em 06/12/2026, no commit `585c699`: build limpo, 49
 * arquivos e 1.498 KB em `.next/static`, 15 frases distintivas tiradas de
 * dentro de seis arquivos de conteúdo pago (cozinha, saúde, comida, direções,
 * chegada, músicas e as simulações). Nenhuma está no pacote. A busca não é
 * cega: as mesmas linhas acham 344 textos de componentes de cliente no mesmo
 * pacote, então ela acharia um vazamento se houvesse.
 *
 * Isso não dispensa repetir a medida — ela vale para aquele commit, não para
 * sempre. É por isso que a defesa de verdade é o `import 'server-only'`, que
 * quebra o build, e este teste é o aviso rápido.
 */

/** Os módulos que carregam conteúdo pago. Nenhum pode ser importado do cliente. */
const SO_NO_SERVIDOR = [
  '@/lib/trilhas',
  '@/lib/trilhas/simulacoes',
  '@/lib/trilhas/kit',
  '@/lib/trilhas/chegada',
  '@/lib/musicas',
  '@/lib/musicas/conteudo',
  '@/lib/numeros',
]

/**
 * A VITRINE: os arquivos de lib/trilhas e lib/musicas que NÃO levam a marca,
 * de propósito, porque o cliente precisa deles.
 *
 * Esta é a lista curta, e é a única que se escreve à mão. Tudo o mais nessas
 * duas pastas tem de ter `server-only` — e é assim que um arquivo de conteúdo
 * novo cai neste teste em vez de entrar desprotegido.
 *
 * Era o contrário até aqui: a lista escrita à mão era a dos PROTEGIDOS, com
 * quatro nomes, e os dezoito arquivos onde o conteúdo mora de verdade não
 * estavam nela nem precisavam estar. Uma lista de permissão protege o que
 * alguém lembrou de listar; uma lista de exceção protege o resto.
 */
const VITRINE = [
  'lib/trilhas/tipos.ts',
  'lib/trilhas/resumo.ts',
  'lib/trilhas/simulacoes-regras.ts',
  'lib/musicas/tipos.ts',
  'lib/musicas/resumo.ts',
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

  it('e TODO arquivo de lib/trilhas e lib/musicas, menos a vitrine', () => {
    const pastas = [join(raiz, 'lib/trilhas'), join(raiz, 'lib/musicas')]
    const semMarca: string[] = []
    let conferidos = 0

    for (const pasta of pastas) {
      for (const caminho of arquivosDe(pasta)) {
        const relativo = caminho.replace(raiz + '/', '')
        if (VITRINE.includes(relativo)) continue
        conferidos++
        const texto = readFileSync(caminho, 'utf-8')
        if (!/^import ['"]server-only['"]/m.test(texto)) semMarca.push(relativo)
      }
    }

    expect(semMarca, 'conteúdo pago sem server-only').toEqual([])
    // Sem este piso, apagar a varredura — ou errar o caminho das pastas —
    // deixaria o teste passar com zero arquivos conferidos.
    expect(conferidos).toBeGreaterThan(25)
  })

  it('a vitrine existe e NÃO leva a marca', () => {
    // O outro lado: se alguém marcar um arquivo da vitrine, o cliente para de
    // conseguir importá-lo e a tela quebra no build — um jeito ruim de
    // descobrir.
    const marcados: string[] = []
    for (const relativo of VITRINE) {
      const texto = readFileSync(join(raiz, relativo), 'utf-8')
      if (/^import ['"]server-only['"]/m.test(texto)) marcados.push(relativo)
    }
    expect(marcados).toEqual([])
  })
})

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
