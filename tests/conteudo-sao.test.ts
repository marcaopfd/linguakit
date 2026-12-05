import { existsSync, readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { MODULES, type Module } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { TRILHAS } from '@/lib/trilhas'
import { SIMULACOES } from '@/lib/trilhas/simulacoes'
import { MUSICAS } from '@/lib/musicas'
import { buildDrill } from '@/lib/drill'
import { frasesDoKit, tamanhoDoKit, TAMANHO_DO_KIT } from '@/lib/trilhas/kit'
import { SECTIONS_EN, SECTIONS_PT } from '@/lib/placement-test'

/**
 * O conteúdo conferido por máquina.
 *
 * Isto não julga se uma tradução é boa — isso é trabalho do Marcos. Procura o
 * que é DEFEITO e não opinião: a pergunta de múltipla escolha cujo gabarito
 * não está entre as opções, o vídeo que termina antes de começar, a simulação
 * apontada por uma lição que não existe.
 *
 * Cada teste junta TODAS as violações antes de falhar, em vez de parar na
 * primeira: com 18 módulos, 40 músicas e centenas de exercícios, falhar uma de
 * cada vez seria uma tarde de rodar e consertar.
 */

const CURSOS: [string, Module[]][] = [['pt', MODULES], ['en', EN_MODULES]]

/** Todo item de exercício do curso, com o endereço de onde ele mora. */
function* itensDoCurso() {
  for (const [curso, modulos] of CURSOS) {
    for (const m of modulos) {
      for (const [iu, u] of m.units.entries()) {
        for (const bloco of [...u.exercises, ...(u.extraExercises ?? [])]) {
          for (const [ii, item] of bloco.items.entries()) {
            yield { onde: `${curso}/${m.id}/u${iu}/${bloco.type}[${ii}]`, item, bloco, unidade: u }
          }
        }
      }
    }
  }
}

describe('exercícios do curso A1–C2', () => {
  it('o gabarito está entre as opções', () => {
    /**
     * O defeito mais caro que existe num exercício: a pessoa lê as opções,
     * escolhe a única que pode estar certa, e o site diz que ela errou — e
     * ainda manda o item para "seus erros", para errar de novo amanhã.
     */
    const ruins: string[] = []
    for (const { onde, item } of itensDoCurso()) {
      if (!item.opts?.length) continue
      if (typeof item.ans === 'number') {
        if (!Number.isInteger(item.ans) || item.ans < 0 || item.ans >= item.opts.length) {
          ruins.push(`${onde}: índice ${item.ans} fora de ${item.opts.length} opções`)
        }
      } else if (!item.opts.includes(item.ans)) {
        ruins.push(`${onde}: "${item.ans}" não está em [${item.opts.join(' | ')}]`)
      }
    }
    expect(ruins).toEqual([])
  })

  it('não há opção repetida', () => {
    // Duas opções idênticas: uma delas é a certa e a outra também, e o site
    // reprova metade de quem acertou.
    const ruins: string[] = []
    for (const { onde, item } of itensDoCurso()) {
      if (!item.opts?.length) continue
      const vistas = new Set(item.opts.map(o => o.trim().toLowerCase()))
      if (vistas.size !== item.opts.length) ruins.push(`${onde}: [${item.opts.join(' | ')}]`)
    }
    expect(ruins).toEqual([])
  })

  it('nenhuma pergunta está em branco', () => {
    const ruins: string[] = []
    for (const { onde, item } of itensDoCurso()) {
      if (!item.q?.trim()) ruins.push(`${onde}: pergunta vazia`)
      if (item.ans === '' || item.ans === undefined || item.ans === null) {
        ruins.push(`${onde}: sem gabarito`)
      }
    }
    expect(ruins).toEqual([])
  })

  it('escolher exige pelo menos duas opções', () => {
    // Uma opção só não é escolha, é um botão.
    const ruins: string[] = []
    for (const { onde, item } of itensDoCurso()) {
      if (item.opts && item.opts.length < 2) ruins.push(`${onde}: ${item.opts.length} opção`)
    }
    expect(ruins).toEqual([])
  })
})

describe('vocabulário e diálogos do curso', () => {
  it('nenhum verbete tem os dois lados iguais', () => {
    // pt igual a en é verbete que não foi traduzido — ou que foi copiado da
    // linha de cima. Nomes próprios e palavras iguais nas duas línguas são a
    // exceção honesta, e por isso a lista abaixo existe.
    const IGUAIS_DE_VERDADE = new Set(['internet', 'hotel', 'taxi', 'pizza', 'chocolate', 'banana', 'hospital', 'normal', 'social', 'total', 'radio', 'sofa', 'blog', 'email', 'nuance'])
    const ruins: string[] = []
    for (const [curso, modulos] of CURSOS) {
      for (const m of modulos) {
        for (const [iu, u] of m.units.entries()) {
          for (const v of [...u.vocabulary, ...(u.extraVocab ?? [])]) {
            const a = v.pt.trim().toLowerCase(), b = v.en.trim().toLowerCase()
            if (a && a === b && !IGUAIS_DE_VERDADE.has(a)) {
              ruins.push(`${curso}/${m.id}/u${iu}: "${v.pt}"`)
            }
          }
        }
      }
    }
    expect(ruins).toEqual([])
  })

  it('todo diálogo tem fala', () => {
    const ruins: string[] = []
    for (const [curso, modulos] of CURSOS) {
      for (const m of modulos) {
        for (const [iu, u] of m.units.entries()) {
          if (!u.dialogue?.lines?.length) ruins.push(`${curso}/${m.id}/u${iu}: diálogo vazio`)
        }
      }
    }
    expect(ruins).toEqual([])
  })

  it('as unidades de um módulo não repetem título', () => {
    // Duas "Hello & Goodbye" no mesmo módulo é conteúdo colado duas vezes.
    const ruins: string[] = []
    for (const [curso, modulos] of CURSOS) {
      for (const m of modulos) {
        const vistos = new Map<string, number>()
        for (const [iu, u] of m.units.entries()) {
          const t = u.title.trim().toLowerCase()
          if (vistos.has(t)) ruins.push(`${curso}/${m.id}: "${u.title}" em u${vistos.get(t)} e u${iu}`)
          else vistos.set(t, iu)
        }
      }
    }
    expect(ruins).toEqual([])
  })
})

describe('as trilhas', () => {
  const modulos = TRILHAS.flatMap(t => t.modulos.map(m => ({ trilha: t.id, m })))

  it('o id de trilha nunca colide com o de nível', () => {
    /**
     * É o id que o progresso e o PDF usam para saber onde a pessoa está, e
     * "viagem-6" nunca pode virar "a1".
     *
     * Os níveis a1–c2 existem NOS DOIS cursos de propósito — mesmo nível,
     * conteúdo diferente —, então a colisão que importa é só entre trilha e
     * nível, e entre trilhas.
     */
    const niveis = new Set([...MODULES, ...EN_MODULES].map(m => m.id))
    const daTrilha = modulos.map(({ m }) => m.id)
    expect(daTrilha.filter(id => niveis.has(id))).toEqual([])
    expect([...new Set(daTrilha.filter((id, i) => daTrilha.indexOf(id) !== i))]).toEqual([])
  })

  it('as perguntas de cena têm gabarito alcançável', () => {
    const ruins: string[] = []
    for (const { trilha, m } of modulos) {
      for (const l of m.licoes) {
        for (const b of l.blocos) {
          if (b.tipo !== 'cena') continue
          for (const [ip, p] of b.cena.perguntas.entries()) {
            const onde = `${trilha}/${m.id}/${l.id}/pergunta[${ip}]`
            if (p.resposta < 0 || p.resposta >= p.opcoes.length) {
              ruins.push(`${onde}: índice ${p.resposta} fora de ${p.opcoes.length}`)
            }
            if (p.opcoes.length < 2) ruins.push(`${onde}: ${p.opcoes.length} opção`)
            if (new Set(p.opcoes.map(o => o.trim().toLowerCase())).size !== p.opcoes.length) {
              ruins.push(`${onde}: opção repetida`)
            }
          }
        }
      }
    }
    expect(ruins).toEqual([])
  })

  it('o trecho de vídeo começa antes de terminar', () => {
    // inicio >= fim é um player que abre e fecha na mesma hora.
    const ruins: string[] = []
    for (const { trilha, m } of modulos) {
      for (const l of m.licoes) {
        for (const b of l.blocos) {
          if (b.tipo === 'cena' && b.cena.inicio >= b.cena.fim) {
            ruins.push(`${trilha}/${m.id}/${l.id}: ${b.cena.inicio}s → ${b.cena.fim}s`)
          }
        }
      }
    }
    expect(ruins).toEqual([])
  })

  it('toda simulação apontada por uma lição existe', () => {
    // Um id errado aqui é uma lição que abre numa tela vazia.
    const existem = new Set(SIMULACOES.map(s => s.id))
    const ruins: string[] = []
    for (const { trilha, m } of modulos) {
      for (const l of m.licoes) {
        for (const b of l.blocos) {
          if (b.tipo === 'simulacao' && !existem.has(b.simulacaoId)) {
            ruins.push(`${trilha}/${m.id}/${l.id}: "${b.simulacaoId}"`)
          }
        }
      }
    }
    expect(ruins).toEqual([])
  })

  it('a numeração dos módulos não pula nem repete', () => {
    // O portão do plano libera o módulo 1 de cada trilha. Numeração furada
    // abre o módulo errado de graça, ou cobra pelo que é amostra.
    const ruins: string[] = []
    for (const t of TRILHAS) {
      if (!t.modulos.length) continue
      const numeros = t.modulos.map(m => m.numero)
      const esperado = t.modulos.map((_, i) => i + 1)
      if (JSON.stringify(numeros) !== JSON.stringify(esperado)) {
        ruins.push(`${t.id}: ${numeros.join(',')} (esperado ${esperado.join(',')})`)
      }
    }
    expect(ruins).toEqual([])
  })

  it('nenhuma frase tem inglês igual ao português', () => {
    const ruins: string[] = []
    for (const { trilha, m } of modulos) {
      for (const l of m.licoes) {
        for (const b of l.blocos) {
          if (b.tipo !== 'frases') continue
          for (const f of b.frases) {
            if (f.en.trim().toLowerCase() === f.pt.trim().toLowerCase()) {
              ruins.push(`${trilha}/${m.id}/${l.id}: "${f.en}"`)
            }
          }
        }
      }
    }
    expect(ruins).toEqual([])
  })

  it('toda trilha disponível tem conteúdo', () => {
    /**
     * "disponível: true" com zero módulos é um cartão que abre no vazio.
     *
     * "geral" fica de fora, e não é exceção preguiçosa: ela É o curso A1–C2,
     * que mora em MODULES/EN_MODULES e não em `modulos`. A linha abaixo
     * confere que ela continua tendo para onde apontar.
     */
    const ruins = TRILHAS.filter(t => t.disponivel && t.id !== 'geral' && !t.modulos.length)
    expect(ruins.map(t => t.id)).toEqual([])
    expect(MODULES.length).toBeGreaterThan(0)
    expect(EN_MODULES.length).toBeGreaterThan(0)
  })
})

describe('as músicas', () => {
  it('as perguntas têm gabarito alcançável', () => {
    const ruins: string[] = []
    for (const m of MUSICAS) {
      for (const [ip, p] of m.perguntas.entries()) {
        const onde = `${m.artista} — ${m.nome} [${ip}]`
        if (p.resposta < 0 || p.resposta >= p.opcoes.length) {
          ruins.push(`${onde}: índice ${p.resposta} fora de ${p.opcoes.length}`)
        }
        if (p.opcoes.length < 2) ruins.push(`${onde}: ${p.opcoes.length} opção`)
        if (new Set(p.opcoes.map(o => o.trim().toLowerCase())).size !== p.opcoes.length) {
          ruins.push(`${onde}: opção repetida`)
        }
      }
    }
    expect(ruins).toEqual([])
  })

  it('o trecho começa antes de terminar', () => {
    const ruins = MUSICAS.filter(m => m.inicio >= m.fim).map(m => `${m.nome}: ${m.inicio}→${m.fim}`)
    expect(ruins).toEqual([])
  })

  it('música pesada avisa antes do play', () => {
    /**
     * `linguagem: 'pesada'` é palavrão ou tema adulto. A tela promete avisar
     * antes do play, e quem está estudando com o filho do lado conta com isso.
     * Sem `aviso`, a promessa não é cumprida e ninguém percebe.
     */
    const ruins = MUSICAS.filter(m => m.linguagem === 'pesada' && !m.aviso?.trim())
      .map(m => `${m.artista} — ${m.nome}`)
    expect(ruins).toEqual([])
  })

  it('nenhum vídeo entra duas vezes', () => {
    const ids = MUSICAS.map(m => m.videoId)
    const repetidos = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]
    expect(repetidos).toEqual([])
  })

  it('toda música tem vocabulário e tarefa', () => {
    // São as duas pontas da aula: o que preparar o ouvido antes, e o que
    // escrever depois. Sem elas sobra um vídeo solto.
    const ruins = MUSICAS
      .filter(m => !m.vocabulario.length || !m.tarefas.length)
      .map(m => `${m.artista} — ${m.nome}`)
    expect(ruins).toEqual([])
  })
})

describe('as simulações', () => {
  it('todo turno oferece escolha, e alguma leva ao fim', () => {
    // Um turno sem opção trava a conversa; uma simulação sem `fecha` nem
    // `saiEmbora` nunca termina.
    const ruins: string[] = []
    for (const s of SIMULACOES) {
      const todas = s.turnos.flatMap(t => t.opcoes)
      s.turnos.forEach((t, i) => {
        if (!t.opcoes.length) ruins.push(`${s.id}/turno${i}: sem opções`)
      })
      if (!todas.some(o => o.fecha || o.saiEmbora)) ruins.push(`${s.id}: não tem saída`)
    }
    expect(ruins).toEqual([])
  })

  it('o id de simulação é único', () => {
    const ids = SIMULACOES.map(s => s.id)
    expect([...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]).toEqual([])
  })
})

describe('a prática gerada', () => {
  /**
   * O conteúdo escrito à mão erra uma unidade de cada vez. O GERADOR erra
   * todas: ele monta 4.234 itens a partir do vocabulário, dos erros comuns e
   * dos diálogos, e um defeito nele aparece em cada unidade dos dois cursos.
   *
   * Semente fixa para o teste ser o mesmo toda vez — o embaralhamento é
   * semeado, então sem isto a suíte passaria ou falharia por sorte.
   */
  const todos = (() => {
    const lista: { onde: string; item: ReturnType<typeof buildDrill>[number] }[] = []
    for (const [curso, modulos] of CURSOS) {
      for (const m of modulos) {
        for (const [iu, u] of m.units.entries()) {
          for (const item of buildDrill(u, { lang: curso, seed: 'semente-fixa' })) {
            lista.push({ onde: `${curso}/${m.id}/u${iu}/${item.key}`, item })
          }
        }
      }
    }
    return lista
  })()

  it('gera a prática dos dois cursos inteiros', () => {
    // Guarda contra o gerador parar de gerar em silêncio.
    expect(todos.length).toBeGreaterThan(4000)
  })

  it('a resposta certa está entre as opções, e o índice aponta para ela', () => {
    const ruins: string[] = []
    for (const { onde, item } of todos) {
      if (!item.options?.length) continue
      if (!item.options.includes(item.expected)) ruins.push(`${onde}: resposta fora das opções`)
      if (item.answerIndex !== undefined && item.options[item.answerIndex] !== item.expected) {
        ruins.push(`${onde}: answerIndex aponta para outra coisa`)
      }
      if (item.options.length < 2) ruins.push(`${onde}: ${item.options.length} opção`)
      if (new Set(item.options.map(o => o.trim().toLowerCase())).size !== item.options.length) {
        ruins.push(`${onde}: opção repetida [${item.options.join(' | ')}]`)
      }
    }
    expect(ruins).toEqual([])
  })

  it('as peças de ordenar montam exatamente a frase', () => {
    // Uma peça a mais ou a menos é um exercício impossível: a pessoa monta a
    // frase certa e sobra palavra na mesa.
    const limpo = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).sort().join(' ')
    const ruins: string[] = []
    for (const { onde, item } of todos) {
      if (item.kind !== 'order') continue
      if (!item.tokens?.length) ruins.push(`${onde}: sem peças`)
      else if (limpo(item.tokens.join(' ')) !== limpo(item.expected)) {
        ruins.push(`${onde}: [${item.tokens.join(' | ')}] ≠ "${item.expected}"`)
      }
    }
    expect(ruins).toEqual([])
  })

  it('nenhum item aparece em branco na fila de revisão', () => {
    /**
     * Dois tipos não têm pergunta escrita de propósito: nas peças de ordenar a
     * pergunta SÃO as fichas, e no "conserte o erro" são as opções. Fora da
     * tela de prática não há nem ficha nem opção, e sem `recall` o cartão da
     * revisão apareceria vazio — a pessoa veria um item sem enunciado e teria
     * de adivinhar o que estava sendo perguntado.
     */
    const ruins = todos
      .filter(({ item }) => !item.question?.trim() && !item.recall?.trim())
      .map(({ onde }) => onde)
    expect(ruins).toEqual([])
  })

  it('toda chave é única dentro da unidade', () => {
    // A chave é o que liga uma resposta ao item no registro de tentativas e na
    // revisão. Repetida, duas perguntas viram a mesma.
    const ruins: string[] = []
    for (const [curso, modulos] of CURSOS) {
      for (const m of modulos) {
        for (const [iu, u] of m.units.entries()) {
          const chaves = buildDrill(u, { lang: curso, seed: 'semente-fixa' }).map(i => i.key)
          const rep = [...new Set(chaves.filter((k, i) => chaves.indexOf(k) !== i))]
          if (rep.length) ruins.push(`${curso}/${m.id}/u${iu}: ${rep.join(', ')}`)
        }
      }
    }
    expect(ruins).toEqual([])
  })
})

describe('o Kit de bolso entrega o que a venda promete', () => {
  it('são cinquenta frases em cada trilha, nem uma a menos', () => {
    /**
     * A página de vendas diz, com estas palavras: "as 50 frases mais
     * importantes da sua trilha num PDF de duas páginas". Entregar 47 seria
     * publicidade enganosa pelo CDC, art. 37, e ninguém ia contar para
     * perceber.
     *
     * E o risco é real, não teórico: em `frasesDoKit` a repetição é tirada
     * DEPOIS do corte das cinquenta. Hoje não há frase repetida entre as
     * cinquenta primeiras de nenhuma trilha, então o número fecha — mas é o
     * tipo de coisa que uma frase nova quebra sem avisar. Este teste é o aviso.
     */
    for (const t of TRILHAS) {
      if (!t.modulos.length) continue
      expect(tamanhoDoKit(t), t.id).toBe(TAMANHO_DO_KIT)
    }
  })

  it('as frases vêm agrupadas na ordem da viagem', () => {
    // Aeroporto antes de polícia: é a ordem em que a pessoa vai precisar.
    for (const t of TRILHAS) {
      if (!t.modulos.length) continue
      const grupos = frasesDoKit(t).map(g => g.modulo)
      const ordem = t.modulos.map(m => m.nome).filter(n => grupos.includes(n))
      expect(grupos, t.id).toEqual(ordem)
    }
  })
})

describe('o teste de nível', () => {
  it('todo gabarito aponta para uma opção que existe', () => {
    // Um índice fora da faixa aqui põe a pessoa no nível errado logo na porta
    // de entrada do produto.
    const ruins: string[] = []
    for (const [curso, secoes] of [['pt', SECTIONS_PT], ['en', SECTIONS_EN]] as const) {
      for (const s of secoes) {
        for (const [i, q] of s.questions.entries()) {
          if (q.ans < 0 || q.ans >= q.opts.length) ruins.push(`${curso}/${s.id}[${i}]: ${q.ans} de ${q.opts.length}`)
          if (q.opts.length < 2) ruins.push(`${curso}/${s.id}[${i}]: ${q.opts.length} opção`)
          if (new Set(q.opts.map(o => o.trim().toLowerCase())).size !== q.opts.length) {
            ruins.push(`${curso}/${s.id}[${i}]: opção repetida`)
          }
        }
      }
    }
    expect(ruins).toEqual([])
  })
})

describe('as letras são as letras que parecem ser', () => {
  it('nenhum arquivo de conteúdo tem sósia de letra nem espaço invisível', () => {
    /**
     * ESTE TESTE NASCEU DE UM ERRO MEU, nesta mesma sessão.
     *
     * Corrigindo o typo "empratra" eu digitei "emprat" + um "а" CIRÍLICO
     * (U+0430). Na tela é a mesma letra. Para a máquina não é: a busca não
     * acha a palavra, o leitor de voz tropeça, e uma resposta digitada com o
     * "a" normal seria julgada errada contra um gabarito com o sósia.
     *
     * Nada avisa — nem o editor, nem o TypeScript, nem o olho. Só uma rede
     * como esta, que lê os bytes.
     *
     * O que entra na lista: cirílico e grego (os sósias de a, c, e, o, p, x…),
     * espaço inquebrável (que vira espaço comum na comparação e não é),
     * largura zero e marcas de direção. O travessão "—" fica de fora porque é
     * o estilo da casa, e o U+200D fica de fora porque é o que cola emoji de
     * família: "👨‍👩‍👧" são três bonecos emendados por ele.
     */
    const sosias = new RegExp('[\\u0400-\\u04FF\\u0370-\\u03FF\\u00A0\\u200B\\u200C\\u200E\\u200F\\u2028\\u2029\\uFEFF]')
    const pastas = [
      'lib/trilhas', 'lib/musicas', 'lib/curriculum.ts', 'lib/curriculum-en.ts',
      'lib/placement-test.ts', 'lib/palavra-do-dia.ts', 'lib/ui-strings.ts',
    ]
    const arquivos: string[] = []
    for (const alvo of pastas) {
      const caminho = join(__dirname, '..', alvo)
      if (!existsSync(caminho)) continue
      if (statSync(caminho).isDirectory()) {
        for (const nome of readdirSync(caminho)) {
          if (nome.endsWith('.ts')) arquivos.push(`${alvo}/${nome}`)
        }
      } else arquivos.push(alvo)
    }
    expect(arquivos.length).toBeGreaterThan(20)

    const ruins: string[] = []
    for (const arquivo of arquivos) {
      const texto = readFileSync(join(__dirname, '..', arquivo), 'utf8')
      for (const [i, linha] of texto.split('\n').entries()) {
        const achado = linha.match(sosias)
        if (achado) {
          const ponto = `U+${achado[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`
          ruins.push(`${arquivo}:${i + 1} ${ponto} em "${linha.trim().slice(0, 70)}"`)
        }
      }
    }
    expect(ruins, `\n${ruins.join('\n')}\n`).toEqual([])
  })
})

describe('o inglês que o curso ensina está escrito certo', () => {
  /**
   * `'Parents evening'` — um apóstrofo que faltava numa das quarenta
   * lições pagas, e que não é detalhe de estilo: a noite de pais na escola
   * é "parents' evening", possessiva. Escrito sem o apóstrofo, o par de
   * combinar ensinava a grafia errada e o aluno levaria a grafia errada
   * para o e-mail da escola do filho.
   *
   * Então a rede é uma varredura, e não uma linha: todo texto em inglês do
   * conteúdo passa por ela. A lista é das contrações que SÓ existem com
   * apóstrofo — "dont" e "theres" não são palavras — mais os compostos
   * possessivos que o curso usa de verdade.
   */
  const SEM_APOSTROFO = new RegExp(
    '\\b(' + [
      'dont', 'doesnt', 'isnt', 'arent', 'wasnt', 'werent', 'cant', 'couldnt',
      'wouldnt', 'shouldnt', 'wont', 'havent', 'hasnt', 'hadnt', 'didnt',
      'Ive', 'youre', 'youve', 'theyre', 'theres', 'whats', 'wheres',
      'oclock',
      // Fora da lista de propósito: "ill", "id", "im", "were", "well",
      // "shed" e "hell" são palavras inglesas de verdade. A comparação é
      // sem caixa alta, então "Ill" e "ill" são a mesma coisa aqui — e
      // "slightly ill" é inglês certo. Uma rede que acusa isso vira ruído
      // e no fim alguém a desliga.

      // Os possessivos que aparecem no conteúdo. Sem o apóstrofo eles não
      // são outra grafia da mesma coisa: são erro.
      'parents evening', 'doctors appointment', 'drivers licence',
      'drivers license', 'childrens', 'mens room', 'womens room',
    ].join('|') + ')\\b',
    'gi',
  )

  /** Toda string de dentro de um objeto de conteúdo, com o caminho até ela. */
  const textos = (onde: string, v: unknown, achados: [string, string][] = []): [string, string][] => {
    if (typeof v === 'string') achados.push([onde, v])
    else if (Array.isArray(v)) v.forEach((x, i) => textos(`${onde}[${i}]`, x, achados))
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) textos(`${onde}.${k}`, x, achados)
    }
    return achados
  }

  /**
   * O que é ERRADO DE PROPÓSITO não conta.
   *
   * O curso ensina pelo erro: `commonMistakes[].wrong` é a grafia errada
   * que o aluno costuma escrever, a `note` ao lado dela cita essa grafia
   * para explicar, e as opções de uma múltipla escolha existem para ter
   * alternativa errada. Acusar isso seria pedir que o curso não mostrasse
   * o erro que ele está corrigindo — "childrens" aparece ali porque é
   * exatamente o que o aluno escreve.
   *
   * As opções saem desta varredura e entram na seguinte, que sabe qual
   * delas é a certa.
   */
  const deProposito = (caminho: string) =>
    /\.commonMistakes\[\d+\]\.(wrong|note)$/.test(caminho) || caminho.includes('.opts[')

  const todas = [
    ...textos('TRILHAS', TRILHAS),
    ...textos('MODULES', MODULES),
    ...textos('EN_MODULES', EN_MODULES),
    ...textos('MUSICAS', MUSICAS),
    ...textos('SIMULACOES', SIMULACOES),
  ].filter(([onde]) => !deProposito(onde))

  it('a varredura está lendo o conteúdo inteiro', () => {
    // Sem isto, um caminho errado faria a lista vir vazia e o teste passar
    // sem olhar nada.
    expect(todas.length).toBeGreaterThan(5000)
  })

  it('nenhuma contração nem possessivo sem apóstrofo', () => {
    const errados = todas
      .flatMap(([onde, texto]) =>
        [...texto.matchAll(SEM_APOSTROFO)].map(m => `${onde}: "${m[0]}" em «${texto.slice(0, 80)}»`))
    expect(errados, `\n${errados.join('\n')}\n`).toEqual([])
  })

  it('e a resposta CERTA de cada múltipla escolha também está certa', () => {
    // As opções ficaram fora da varredura acima porque uma delas é errada
    // por ofício. Aqui sabemos qual é a certa — `ans` é o índice — então a
    // rede volta a valer para ela, e só para ela.
    const errados: string[] = []
    let conferidas = 0
    for (const [nome, modulos] of [['MODULES', MODULES], ['EN_MODULES', EN_MODULES]] as const)
      for (const m of modulos)
        for (const [ui, u] of m.units.entries())
          for (const lista of [u.exercises ?? [], u.extraExercises ?? []])
            for (const [ei, ex] of lista.entries())
              for (const [ii, item] of ex.items.entries()) {
                const certa = typeof item.ans === 'number' ? item.opts?.[item.ans] : item.ans
                for (const texto of [certa, ...(item.tambemAceita ?? [])]) {
                  if (typeof texto !== 'string') continue
                  conferidas++
                  for (const achado of texto.matchAll(SEM_APOSTROFO)) {
                    errados.push(`${nome}/${m.id}/u${ui + 1}/e${ei}/i${ii}: "${achado[0]}" em «${texto}»`)
                  }
                }
              }
    expect(conferidas).toBeGreaterThan(500)
    expect(errados, `\n${errados.join('\n')}\n`).toEqual([])
  })

  it('e a rede pega de verdade o caso que a motivou', () => {
    // A mutação, como teste: se a regex parar de casar, isto avisa.
    expect('Reunião de pais / Parents evening').toMatch(SEM_APOSTROFO)
    expect("Parents' evening".match(SEM_APOSTROFO)).toBeNull()
  })
})
