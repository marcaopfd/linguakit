import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

/**
 * O que a gente promete tem que existir.
 *
 * A promessa de "pausar a assinatura por até três meses" nasceu numa tela e
 * foi copiada para cinco — landing, planos, paywall, reembolso e contato —
 * antes de alguém conferir se dava para cumprir. Não dava: a Kiwify não tem
 * evento de pausa nenhum na lista de gatilhos dela, então nada no sistema
 * jamais colocaria um aluno em pausa.
 *
 * Isto é pior do que um bug: é o cliente cobrando uma coisa que você
 * anunciou e não tem como entregar — e é a mesma família do preço anunciado
 * diferente do cobrado (CDC, art. 30 e 37, que obrigam a cumprir o que foi
 * veiculado).
 *
 * O mecanismo de pausa continua no código (lib/plano.ts sabe o que fazer com
 * um aluno pausado, e está testado). O que saiu foi a PROMESSA. Se um dia
 * existir um jeito de pausar de verdade, é só apagar este arquivo.
 */

const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

/** Todo arquivo de código sob uma pasta, recursivamente. */
function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap(nome => {
    const alvo = join(dir, nome)
    if (nome === 'node_modules' || nome.startsWith('.')) return []
    if (statSync(alvo).isDirectory()) return arquivos(alvo)
    return /\.(ts|tsx|js|mjs|cjs)$/.test(nome) ? [alvo] : []
  })
}


/** Tudo que o cliente lê antes ou depois de pagar. */
const TELAS_DE_VENDA = [
  'app/ingles-para-morar-fora/page.tsx',
  'app/learn/[studentId]/assinar/view.tsx',
  'app/reembolso/page.tsx',
  'app/contato/page.tsx',
  'components/Paywall.tsx',
]

const semComentarios = (fonte: string) => fonte
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

describe('as promessas das telas de venda', () => {
  it('não oferece pausar a assinatura, que a Kiwify não sabe fazer', () => {
    for (const tela of TELAS_DE_VENDA) {
      const copy = semComentarios(ler(tela))
      expect(copy, `${tela} promete pausa`).not.toMatch(/paus(ar|a\b)/i)
    }
  })

  it('não promete prazo de pausa em meses', () => {
    for (const tela of TELAS_DE_VENDA) {
      expect(semComentarios(ler(tela)), tela).not.toMatch(/três meses/i)
    }
  })

  it('mantém o mecanismo de pausa, que não é promessa e pode voltar a servir', () => {
    // Tirar a oferta da copy não é motivo para jogar fora a regra: ela está
    // certa, está testada, e um painel de pausa manual a usaria amanhã.
    expect(ler('lib/plano.ts')).toContain("'paused'")
  })
})

describe('as instruções de cancelamento', () => {
  const assinar = ler('app/learn/[studentId]/assinar/view.tsx')
  const copy = semComentarios(assinar)

  it('não manda o aluno para um endereço da Kiwify que eu não conferi', () => {
    // Eu publiquei dashboard.kiwify.com.br/minhas-compras, tirado de um
    // artigo de terceiro, sem abrir. Dava 404 — e o aluno encontrou isso
    // justamente na hora de cancelar. Link quebrado ali é pior do que link
    // nenhum: parece empresa escondendo a saída.
    expect(copy).not.toContain('minhas-compras')
    expect(copy).not.toMatch(/dashboard\.kiwify/)
  })

  it('mantém os dois caminhos que não dependem de adivinhar URL', () => {
    // O botão do e-mail, que a própria Kiwify documenta, e falar comigo.
    expect(copy).toContain('Pagamento de assinatura aprovado')
    expect(copy).toContain('/contato')
  })
})

/**
 * O BLOCO 4 COMEÇOU AQUI: a página de vendas prometia quatro coisas que o
 * código não faz. Cada `it` abaixo guarda uma delas, e cada uma foi MEDIDA
 * antes de a copy ser reescrita — não deduzida da leitura.
 */

describe('a promessa de funcionar sem internet', () => {
  it('o aplicativo não tem service worker nenhum, então ele não abre offline', () => {
    /**
     * A landing dizia que a conversa com o personagem "funciona com o celular
     * no modo avião". A primeira parte da frase é verdadeira e é o diferencial
     * do produto — a árvore é escrita à mão, não há IA em tempo de aula —, e
     * foi isso que fez a frase soar plausível e sobreviver à revisão.
     *
     * Só que abrir sem rede é outra coisa: precisa de service worker, e não
     * existe nenhum. `grep` por `serviceWorker`, `next-pwa` e `workbox` não
     * acha nada, e não há `sw.js` nem `service-worker.*` em `public/`. O
     * aluno que confiasse nisso descobriria no avião, que é exatamente a hora
     * em que ele não tem como reclamar.
     */
    const codigo = ['app', 'components', 'lib', 'public']
      .filter(d => existsSync(join(__dirname, '..', d)))
      .flatMap(d => arquivos(join(__dirname, '..', d)))

    const registra = codigo.filter(f => /serviceWorker|workbox|next-pwa/.test(readFileSync(f, 'utf8')))
    expect(registra).toEqual([])
    expect(codigo.filter(f => /\/(sw|service-worker)\.[cm]?js$/.test(f))).toEqual([])
  })

  it('e por isso nenhuma tela de venda promete o modo avião', () => {
    for (const tela of [...TELAS_DE_VENDA, 'docs/kiwify.md']) {
      expect(semComentarios(ler(tela)), tela).not.toMatch(/modo avião/i)
    }
  })

  it('a promessa offline continua existindo, e é do PDF, que é um arquivo', () => {
    // Não é para apagar a ideia: ela é verdadeira em um lugar. O kit de bolso
    // é um PDF baixado, e um PDF no celular abre sem rede.
    const landing = semComentarios(ler('app/ingles-para-morar-fora/page.tsx'))
    const kit = landing.slice(landing.indexOf('O kit de bolso'))
    expect(kit.slice(0, 400)).toMatch(/sem dados|sem internet/)
  })
})

describe('o tamanho do kit de bolso', () => {
  it('nenhuma tela crava um número de páginas', () => {
    /**
     * Dizia "num PDF de duas páginas". Renderizei os dois kits com
     * `renderToBuffer` e contei os `/Type /Page`: a trilha Viagem dá 7
     * páginas e a de morar fora dá 9. Três a quatro vezes o prometido.
     *
     * A copy nova não cita número nenhum, de propósito: o kit tem 50 frases
     * da trilha do aluno, e o número de páginas muda quando o conteúdo muda.
     * Qualquer número ali volta a mentir sozinho no dia em que uma frase
     * entra.
     */
    for (const tela of [...TELAS_DE_VENDA, 'docs/kiwify.md']) {
      expect(semComentarios(ler(tela)), tela).not.toMatch(/PDF de (uma|duas|três|\d+) páginas?/i)
    }
  })
})

describe('quem escreveu o quê', () => {
  it('o currículo A1–C2 é gerado por script, e a copy não diz o contrário', () => {
    /**
     * `/contato` dizia "uma pessoa só, que escreveu cada frase do curso".
     * `lib/curriculum-en.ts` começa com "Auto-generated English course
     * curriculum", e `scripts/generate-en-curriculum.mjs` importa o SDK da
     * Anthropic — as 1250 frases do curso grátis saíram de lá.
     *
     * O que é escrito à mão são as trilhas e as simulações: nenhum arquivo de
     * `lib/trilhas/` é gerado, e eles trazem a voz de quem escreveu ("quem
     * escreveu este módulo lavou prato antes de virar chef"). A copy agora
     * promete isso, que é verdade, e não o resto.
     */
    expect(ler('lib/curriculum-en.ts')).toContain('Auto-generated')
    expect(ler('scripts/generate-en-curriculum.mjs')).toContain('@anthropic-ai/sdk')

    const contato = semComentarios(ler('app/contato/page.tsx'))
    expect(contato).not.toMatch(/escreveu cada frase/)
    expect(contato).toMatch(/trilhas e as conversas/)
  })

  it('o que sobrou da promessa é o que ninguém gera na hora da aula', () => {
    // Esta é a parte verdadeira e vale repetir: a árvore das simulações é
    // escrita à mão, e é o motivo de a resposta ser sempre a mesma.
    expect(ler('lib/trilhas/simulacoes.ts')).toContain('Sem IA, de propósito')
    expect(semComentarios(ler('docs/kiwify.md'))).toMatch(/escritas à mão, uma por uma/)
  })
})

describe('as conversas citadas na venda', () => {
  const simulacoes = ler('lib/trilhas/simulacoes.ts')
  const papeis = [...simulacoes.matchAll(/^\s*papel: '(.+?)',$/gm)].map(m => m[1])
  const ids = [...simulacoes.matchAll(/^\s*id: '(.+?)',$/gm)].map(m => m[1])

  /**
   * Como cada conversa é chamada na venda.
   *
   * A landing listava CINCO e logo acima dizia `{n.conversas}`, que era 6 — e
   * o `docs/kiwify.md` escrevia "6 conversas" e listava cinco na mesma linha.
   * Pior: não havia corretor nenhum. A conversa do aluguel é com a
   * PROPRIETÁRIA do imóvel, e a diferença não é cosmética — negociar com quem
   * é dono é outra conversa, e é a razão de a simulação existir.
   *
   * Contar sozinho não resolveria: `{n.conversas}` sempre esteve certo, e foi
   * a LISTA que ficou para trás. Por isso o teste é este: toda conversa que
   * existe tem de estar nomeada nas duas telas de venda, e o nome está aqui,
   * escrito à mão, porque é um nome de venda ("o senhorio na vistoria de
   * saída") e não o `papel` do arquivo.
   */
  const COMO_A_VENDA_CHAMA: Record<string, string> = {
    'mercado-bolsa': 'vendedor do mercado em Bangkok',
    'taxi-sem-taximetro': 'taxista sem taxímetro',
    'hotel-upgrade': 'recepção do hotel',
    'restaurante-prato-errado': 'garçom em Londres',
    'aluguel-negociar': 'proprietária do apartamento',
    'entrevista-cozinha': 'chef na entrevista',
    'banco-sem-comprovante': 'atendente do banco',
    'caucao-na-saida': 'senhorio na vistoria de saída',
    'holerite-com-horas-a-menos': 'gerente que pagou',
    'clinico-ao-telefone': 'recepcionista do médico',
    'conexao-perdida': 'voo perdido',
  }

  it('toda conversa escrita está nomeada nas duas telas de venda', () => {
    expect(ids.length).toBeGreaterThanOrEqual(11)
    expect(Object.keys(COMO_A_VENDA_CHAMA).sort()).toEqual([...ids].sort())

    for (const tela of ['app/ingles-para-morar-fora/page.tsx', 'docs/kiwify.md']) {
      const copy = semComentarios(ler(tela)).replace(/\s+/g, ' ')
      for (const [id, nome] of Object.entries(COMO_A_VENDA_CHAMA)) {
        expect(copy, `${tela} não nomeia ${id}`).toContain(nome)
      }
      expect(copy, tela).not.toMatch(/corretor/)
    }
  })

  it('a conversa da proprietária não vira corretor', () => {
    expect(papeis.some(p => p.includes('proprietária'))).toBe(true)
    expect(papeis.every(p => !p.includes('corretor'))).toBe(true)
  })

  it('a venda não promete preço onde a conversa não tem preço', () => {
    /*
     * Seis das onze são de missão: banco, holerite, clínico, entrevista e a
     * degustação não têm número na mesa. A copy dizia "Cada escolha muda o
     * preço" para todas — e isso deixou de ser verdade no dia em que a
     * primeira conversa sem preço entrou.
     */
    for (const tela of ['app/ingles-para-morar-fora/page.tsx', 'docs/kiwify.md']) {
      const copy = semComentarios(ler(tela)).replace(/\s+/g, ' ')
      expect(copy, tela).not.toMatch(/Cada escolha muda o preço/)
      expect(copy, tela).not.toMatch(/\d+ negociações com placar/)
    }
  })

  it('diz quais são grátis, porque duas são', () => {
    // Uma por trilha: as duas têm módulo 1 grátis, e conversa paga dentro de
    // módulo grátis é conversa que ninguém joga.
    expect(simulacoes.match(/livre: true/g)!).toHaveLength(2)
    for (const tela of ['app/ingles-para-morar-fora/page.tsx', 'docs/kiwify.md']) {
      const copy = semComentarios(ler(tela)).replace(/\s+/g, ' ')
      expect(copy, tela).toMatch(/voo perdido/)
      expect(copy, tela).toMatch(/atendente do banco/)
    }
  })
})

describe('a promessa de sotaque', () => {
  it('o seletor só oferece o que o aparelho tem, e a copy avisa disso', () => {
    /**
     * `AccentPicker` é honesto por dentro: lista só os sotaques com voz
     * instalada, nomeia os que faltam e se esconde quando sobram menos de
     * dois. A landing é que prometia os quatro de cara — "Irlanda, Austrália,
     * Reino Unido ou Estados Unidos" — sem dizer que o som sai de
     * `window.speechSynthesis`, ou seja, do aparelho do aluno.
     *
     * Em celular com uma voz de inglês só, o seletor nem aparece. A promessa
     * agora diz de onde vem o som.
     */
    const picker = ler('components/AccentPicker.tsx')
    expect(picker).toContain('available.length < 2')
    expect(picker).toContain('t.accentMissing')

    const home = semComentarios(ler('app/page.tsx'))
    const ponto = home.slice(home.indexOf('No sotaque de onde você vai'))
    expect(ponto.slice(0, 500)).toMatch(/vozes do seu próprio aparelho/)
  })
})
