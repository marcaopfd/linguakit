import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { semComentarios } from './sem-comentarios'
import {
  LIMITE_DA_BUSCA, MAXIMO_POR_PAGINA, POR_PAGINA, TEXTO_DO_SELO,
  lerFiltro, ondeAssinaturaVale, ondeDoFiltro, pularAte, seloDoPlano,
} from '@/lib/painel'
import { FILA_SEM_RESPOSTA, HISTORICO_RESPONDIDAS, TETO_DA_FILA } from '@/lib/duvidas'
import { assinaturaValendo } from '@/lib/plano'

const ler = (f: string) => readFileSync(f, 'utf8')
const codigo = (f: string) => semComentarios(ler(f))

/**
 * A fila de dúvidas, que afundava.
 *
 * Medido no banco de desenvolvimento antes de mexer: com três dúvidas
 * respondidas e uma nova, `orderBy: [{ answeredAt: 'asc' }, …]` punha a nova em
 * QUARTO lugar — Postgres manda NULL para o fim em ASC — e com a janela de 200
 * cheia ela não saía. O comentário da página e o do schema diziam o contrário.
 */
describe('a fila de dúvidas não pode afundar no histórico', () => {
  it('são duas consultas, e cada uma pergunta uma coisa', () => {
    expect(FILA_SEM_RESPOSTA.where).toEqual({ answeredAt: null })
    expect(HISTORICO_RESPONDIDAS.where).toEqual({ answeredAt: { not: null } })
  })

  it('a fila é a mais antiga primeiro, e o histórico a resposta mais recente', () => {
    // A fila é vez: quem esperou mais vem antes. O histórico é consulta: o que
    // se procura é a resposta de ontem, não a do primeiro mês.
    expect(FILA_SEM_RESPOSTA.orderBy).toEqual({ createdAt: 'asc' })
    expect(HISTORICO_RESPONDIDAS.orderBy).toEqual({ answeredAt: 'desc' })
  })

  it('nenhuma das duas depende de ordenação de NULL', () => {
    // `nulls: 'first'` consertaria a ordem e não a janela. Cada consulta FILTRA
    // pelo nulo em vez de ordenar por ele, então não há nulo para ordenar.
    for (const q of [FILA_SEM_RESPOSTA, HISTORICO_RESPONDIDAS]) {
      expect(JSON.stringify(q.orderBy)).not.toContain('nulls')
    }
  })

  it('o teto da fila é maior que o do histórico', () => {
    // Senão o histórico volta a poder empurrar o trabalho para fora.
    expect(TETO_DA_FILA).toBeGreaterThan(HISTORICO_RESPONDIDAS.take)
  })

  it('a página do painel usa as duas, e não mais uma só', () => {
    const fonte = codigo('app/painel/duvidas/page.tsx')
    expect(fonte).toContain('FILA_SEM_RESPOSTA')
    expect(fonte).toContain('HISTORICO_RESPONDIDAS')
    // A consulta velha, inteira, não voltou.
    expect(fonte).not.toContain("answeredAt: 'asc'")
  })

  it('a fila vem antes do histórico no array que a tela recebe', () => {
    // A tela separa as seções filtrando a lista e preserva a ordem recebida.
    const fonte = codigo('app/painel/duvidas/page.tsx')
    expect(fonte).toContain('[...fila, ...historico]')
  })
})

describe('apagar uma dúvida não pode criar uma dúvida', () => {
  it('o sucesso do DELETE remove da lista, em vez de zerar a resposta', () => {
    const fonte = codigo('app/painel/duvidas/view.tsx')
    // Era `onMudar(id, { resposta: null, publicada: false })`: resposta nula é
    // o que define a FILA nesta tela, então a apagada subia para "Esperando
    // você" — trabalho inventado por cima do trabalho real.
    expect(fonte).not.toMatch(/onMudar\([^)]*resposta: null/)
    expect(fonte).toContain('onApagar(duvida.id)')
    expect(fonte).toContain('l.filter(d => d.id !== id)')
  })

  it('não pede mais para recarregar a página', () => {
    expect(ler('app/painel/duvidas/view.tsx')).not.toContain('Recarregue para sumir')
  })
})

describe('o filtro da lista de alunos', () => {
  it('sem nada na URL, é a primeira página do tamanho padrão', () => {
    const f = lerFiltro(new URLSearchParams(''))
    expect(f).toEqual({ pagina: 1, porPagina: POR_PAGINA, busca: '', curso: null, plano: null })
    expect(pularAte(f)).toBe(0)
  })

  it('lixo na URL vira o padrão, e não erro', () => {
    // É a lista do professor: devolver 400 por causa de um link velho trocaria
    // uma tela que funciona por uma que não.
    for (const q of ['page=abc', 'page=-5', 'page=0', 'limit=0', 'limit=-9', 'curso=klingon', 'plano=talvez']) {
      const f = lerFiltro(new URLSearchParams(q))
      expect(f.pagina, q).toBeGreaterThanOrEqual(1)
      expect(f.porPagina, q).toBeGreaterThanOrEqual(1)
      expect(['en', 'pt', null], q).toContain(f.curso)
      expect(['pago', 'free', null], q).toContain(f.plano)
    }
  })

  it('o teto por página existe, porque limit vem da URL', () => {
    // `?limit=999999` numa consulta que carrega o teste de cada aluno é a
    // consulta que a paginação veio consertar, com um parâmetro a mais.
    expect(lerFiltro(new URLSearchParams('limit=999999')).porPagina).toBe(MAXIMO_POR_PAGINA)
  })

  it('a busca é limpa e tem teto', () => {
    expect(lerFiltro(new URLSearchParams('q=%20%20ana%20%20maria%20')).busca).toBe('ana maria')
    expect(lerFiltro(new URLSearchParams(`q=${'a'.repeat(500)}`)).busca.length).toBe(LIMITE_DA_BUSCA)
  })

  it('pula a página certa', () => {
    expect(pularAte({ pagina: 1, porPagina: 50 })).toBe(0)
    expect(pularAte({ pagina: 3, porPagina: 50 })).toBe(100)
  })
})

/**
 * O furo que eu mesmo abri e o teste pegou antes do banco.
 *
 * A primeira versão de `ondeDoFiltro` fazia `Object.assign(onde, ondeAssinatura
 * Vale(agora))`, e `ondeAssinaturaVale` TEM uma chave `OR` — a mesma que a
 * busca usa. Buscar "ana" e filtrar por assinante ao mesmo tempo apagava a
 * busca em silêncio: a tela trazia todos os assinantes como se fossem os "ana".
 */
describe('busca e filtro de plano juntos não se comem', () => {
  const comOs = (q: string) => JSON.stringify(ondeDoFiltro(lerFiltro(new URLSearchParams(q))))

  it('a busca sobrevive ao filtro de plano', () => {
    const j = comOs('q=ana&plano=pago')
    expect(j).toContain('ana')
    expect(j).toContain('planStatus')
  })

  it('o curso sobrevive aos outros dois', () => {
    const j = comOs('q=ana&curso=pt&plano=pago')
    expect(j).toContain('ana')
    expect(j).toContain('"pt"')
    expect(j).toContain('planStatus')
  })

  it('cada pedaço entra na lista AND, e nenhum no mesmo nível do outro', () => {
    const onde = ondeDoFiltro(lerFiltro(new URLSearchParams('q=ana&curso=pt&plano=pago')))
    expect(Array.isArray(onde.AND)).toBe(true)
    expect((onde.AND as unknown[]).length).toBe(3)
    // Nada solto fora do AND: é como uma chave repetida apagaria a outra.
    expect(Object.keys(onde)).toEqual(['AND'])
  })

  it('sem filtro nenhum, o where é vazio — e não um AND de nada', () => {
    expect(ondeDoFiltro(lerFiltro(new URLSearchParams('')))).toEqual({})
  })

  it('o curso olha as duas colunas onde ele mora', () => {
    // Quem só fez o teste e nunca abriu conta tem o curso em testResult.
    // Medido: com `course: 'pt'` sozinho, esse aluno desaparecia de um filtro
    // que ele atende.
    const j = comOs('curso=pt')
    expect(j).toContain('testResult')
  })

  it('"sem assinatura" é o NOT exato de "assinante"', () => {
    // Não `plan: 'free'`: quem assinou e deixou vencer não é assinante, e
    // sumiria das duas listas se cada uma tivesse a sua definição.
    const agora = new Date()
    const pago = ondeDoFiltro({ pagina: 1, porPagina: 50, busca: '', curso: null, plano: 'pago' }, agora)
    const free = ondeDoFiltro({ pagina: 1, porPagina: 50, busca: '', curso: null, plano: 'free' }, agora)
    expect((free.AND as { NOT: unknown }[])[0].NOT).toEqual((pago.AND as unknown[])[0])
    expect(JSON.stringify(free)).not.toContain('"plan":"free"')
  })
})

/**
 * O selo e a régua do produto dizem a mesma coisa.
 *
 * `assinaturaValendo` decide o acesso; `seloDoPlano` decide a palavra na tela.
 * Duas funções, uma verdade — e a hora em que elas divergem é a hora em que o
 * painel diz "assinante" para quem está trancado do lado de fora.
 */
describe('o selo de plano não inventa uma segunda régua', () => {
  const agora = new Date('2026-06-15T12:00:00Z')
  const passado = new Date('2026-01-01T00:00:00Z')
  const futuro = new Date('2027-01-01T00:00:00Z')

  it('"pago" é exatamente quando a assinatura vale, nos 27 cruzamentos', () => {
    let conferidos = 0
    for (const plan of ['free', 'monthly', 'annual']) {
      for (const planStatus of ['active', 'paused', 'canceled']) {
        for (const renewsAt of [null, passado, futuro]) {
          const aluno = { plan, planStatus, renewsAt }
          const rotulo = `${plan}/${planStatus}/${renewsAt ?? 'sem data'}`
          expect(seloDoPlano(aluno, agora) === 'pago', rotulo)
            .toBe(assinaturaValendo(aluno, agora))
          conferidos++
        }
      }
    }
    expect(conferidos).toBe(27)
  })

  it('vencido não é grátis', () => {
    // Quem já pagou uma vez é a venda mais barata que existe. Tratá-lo como
    // estranho na própria lista joga isso fora.
    expect(seloDoPlano({ plan: 'monthly', planStatus: 'active', renewsAt: passado }, agora)).toBe('vencido')
    expect(seloDoPlano({ plan: 'free' }, agora)).toBe('gratis')
    expect(seloDoPlano({ plan: 'annual', planStatus: 'paused', renewsAt: futuro }, agora)).toBe('pausado')
  })

  it('cada selo tem texto em português', () => {
    for (const selo of ['pago', 'vencido', 'pausado', 'gratis'] as const) {
      expect(TEXTO_DO_SELO[selo]).toBeTruthy()
    }
  })

  it('a consulta de "assinante" traduz a função inteira', () => {
    // Medido contra `assinaturaValendo` nos 27 cruzamentos semeados no banco de
    // desenvolvimento: as duas concordaram em todos. Aqui ficam as três partes
    // que a tradução precisa ter para isso continuar verdade.
    const onde = JSON.stringify(ondeAssinaturaVale(new Date()))
    expect(onde).toContain('"plan":{"not":"free"}')
    expect(onde).toContain('"planStatus":{"not":"paused"}')
    expect(onde).toContain('"gt"')
  })
})

describe('a rota da lista devolve uma página, e diz quantas são', () => {
  const fonte = codigo('app/api/results/route.ts')

  it('tem teto e salto, vindos do filtro', () => {
    expect(fonte).toContain('skip: pularAte(filtro)')
    expect(fonte).toContain('take: filtro.porPagina')
  })

  it('manda o total, porque students.length virou "quantos cabem na página"', () => {
    expect(fonte).toContain('prisma.student.count')
    expect(fonte).toMatch(/total,/)
    expect(fonte).toContain('paginas')
  })

  it('manda o plano e o selo, que a tela não recebia', () => {
    expect(fonte).toContain('plan: true')
    expect(fonte).toContain('planStatus: true')
    expect(fonte).toContain('seloDoPlano(s)')
  })

  it('a lista da newsletter é um pedido à parte, e carrega só o e-mail', () => {
    // Com a tela paginada, copiar "os inscritos desta página" seria copiar a
    // lista errada sem dar nenhum sinal: o resultado continua plausível.
    expect(fonte).toContain("get('emails') === 'newsletter'")
    expect(fonte).toContain('select: { email: true }')
    expect(codigo('app/students/page.tsx')).toContain('emails=newsletter')
  })

  it('o portão do professor é a primeira coisa, antes de ler a URL', () => {
    const corpo = fonte.slice(fonte.indexOf('export async function GET'))
    // A presença PRIMEIRO, e só depois a ordem. `indexOf` devolve -1 quando não
    // acha, e -1 é menor que qualquer índice: sem esta linha, o teste passaria
    // exatamente quando o portão fosse apagado. Mutação medida.
    expect(corpo).toContain('requireTeacher')
    expect(corpo).toContain('searchParams')
    expect(corpo.indexOf('requireTeacher')).toBeLessThan(corpo.indexOf('searchParams'))
  })
})

describe('os links do aluno valem para TODO aluno', () => {
  const fonte = ler('app/students/page.tsx')

  it('"Ver progresso" e "Link do curso" ficam fora do bloco do teste de nível', () => {
    // Eles moravam dentro do `{r && …}` que desenha as barras de habilidade do
    // teste. Quem se cadastrou em /cadastro e nunca fez o teste — justamente
    // quem vem da página de vendas — não tinha link nenhum.
    const inicio = fonte.indexOf('{r && (')
    expect(inicio).toBeGreaterThan(0)
    const fim = fonte.indexOf('\n      )}', inicio)
    expect(fim).toBeGreaterThan(inicio)
    const dentroDoTeste = fonte.slice(inicio, fim)
    expect(dentroDoTeste).not.toContain('Ver progresso')
    expect(dentroDoTeste).not.toContain('Link do curso')
    // E continuam existindo, do lado de fora.
    expect(fonte).toContain('Ver progresso')
    expect(fonte).toContain('Link do curso')
  })
})

describe('ligar à mão um pagamento que não achou dono', () => {
  const fonte = codigo('app/api/pagamentos/vincular/route.ts')

  it('o portão do professor vem antes de ler o corpo', () => {
    // É a única linha do código onde "provado" é afirmado por uma pessoa em vez
    // de por um token assinado — e é por isso que ele vem antes de tudo.
    //
    // A primeira versão deste teste era só a comparação de índices, e a mutação
    // que APAGA o portão passou verde: `indexOf` devolve -1 e -1 é menor que
    // qualquer coisa. O teste dizia "o portão vem primeiro" e aceitava "não há
    // portão". Presença primeiro, ordem depois.
    expect(fonte).toContain('await requireTeacher(req)')
    expect(fonte).toContain('if (negado) return negado')
    expect(fonte.indexOf('requireTeacher')).toBeLessThan(fonte.indexOf('req.json'))
  })

  it('aplica pelo mesmo caminho do cadastro, com a prova', () => {
    expect(fonte).toContain('aplicarPagamentoPendente(aviso.email, aluno.id, { provado: true })')
  })

  it('recusa um aviso que já tem dono', () => {
    // Remendar por cima da assinatura de outra pessoa criaria o problema que a
    // lista de pagamentos sem dono existe para evitar.
    expect(fonte).toMatch(/if \(aviso\.studentId\)/)
    expect(fonte).toContain('status: 409')
  })

  it('aceita o aluno por e-mail ou por id', () => {
    expect(fonte).toContain("alvo.includes('@')")
    expect(fonte).toContain('normaliseEmail(alvo)')
  })

  it('a tela confirma antes, porque isto libera um plano pago', () => {
    const tela = codigo('app/students/page.tsx')
    expect(tela).toContain("fetch('/api/pagamentos/vincular'")
    const vincular = tela.slice(tela.indexOf('async function vincular'))
    expect(vincular.indexOf('confirm(')).toBeLessThan(vincular.indexOf('fetch('))
  })

  it('o aviso da tela não promete mais que o plano entra sozinho', () => {
    // Entrava — para quem digitasse o e-mail. O portão de lib/pagamento.ts
    // fechou isso, e a frase antiga me faria esperar sentado.
    const tela = ler('app/students/page.tsx')
    expect(tela).not.toContain('o plano entra sozinho')
    expect(tela).toContain('link do e-mail')
  })
})
