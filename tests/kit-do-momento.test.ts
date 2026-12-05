import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { semComentarios } from './sem-comentarios'
import { TRILHAS } from '@/lib/trilhas'
import {
  TAMANHO_DO_KIT, TAMANHO_DO_MOMENTO, frasesDoKit, frasesDoMomento, tamanhoDoKit,
} from '@/lib/trilhas/kit'
import { uiStrings } from '@/lib/ui-strings'
import {
  FRASE_DO_BALCAO, ITENS_DA_CHEGADA, TRILHA_DO_CHECKLIST,
  frasesDoChecklist, frasesEscritas, tarefasDaChegada,
} from '@/lib/trilhas/chegada'

const ler = (f: string) => readFileSync(f, 'utf8')
const codigo = (f: string) => semComentarios(ler(f))

const pagas = TRILHAS.filter(t => t.disponivel && t.id !== 'geral')

/**
 * O Kit de bolso era invisível para quem não paga.
 *
 * Medido no produto rodando antes de mexer: na trilha Viagem, um aluno sem
 * plano não encontrava "Kit de bolso (PDF)" uma única vez no HTML da página, e
 * um assinante encontrava. Não era cadeado — era ausência: a pessoa não sabia
 * que o Kit existe, e não se deseja o que não se vê.
 *
 * É o contrário do que o resto daquela tela faz. O comentário do mapa da
 * trilha diz, com todas as letras, que nada fica escondido porque "esconder o
 * que vem depois é o que faz um curso parecer que acabou" — e o módulo 2
 * aparece com selo "Plano". O Kit, que é o material que a pessoa leva no
 * bolso no dia da viagem, não aparecia.
 */
describe('o Kit de bolso aparece para quem ainda não paga', () => {
  const mapa = codigo('app/learn/[studentId]/trilha/[trilha]/view.tsx')

  it('o cartão não depende mais de ser assinante para existir', () => {
    // Era `{temKit && assinante && (`. Hoje é `{temKit && (`, e quem muda com
    // o plano é o DESTINO do link, não a existência do cartão.
    expect(mapa).not.toContain('temKit && assinante')
    expect(mapa).toContain('{temKit && (')
  })

  it('quem assina baixa o PDF; quem não assina vai para o plano', () => {
    expect(mapa).toContain('href={`/api/pdf/trilha/${trilha.id}?s=${studentId}`}')
    expect(mapa).toContain('paraAssinar={`/learn/${studentId}/assinar`}')
    // É o cartão que escolhe entre os dois, e não o chamador.
    expect(mapa).toContain('href={assinante ? href : paraAssinar}')
  })

  it('o tamanho do material aparece nos dois casos', () => {
    // É ele que diz o tamanho do que está do outro lado do cadeado. Um cartão
    // fechado sem número seria um cadeado sem motivo.
    expect(mapa).toContain('{assinante ? sub : `${sub} ${fechado}`}')
    expect(mapa).toContain('sub={t.kitSub(frasesNoKit)}')
    expect(mapa).toContain('fechado={t.kitFechado}')
  })

  it('a regra do cadeado existe uma vez, não duas', () => {
    // Dois blocos copiados seriam duas chances de um deles voltar a sumir
    // para quem não paga. Há um componente só, e dois usos dele.
    expect(mapa.split('function CartaoDeMaterial').length - 1).toBe(1)
    expect(mapa.split('<CartaoDeMaterial').length - 1).toBe(2)
    expect(mapa.split('href={assinante ?').length - 1).toBe(1)
  })

  it('mostrar o cartão não abre o PDF', () => {
    // A rota continua cobrando o plano, e é ela que guarda o arquivo.
    // Medido: aluno sem plano recebe 402 na URL do kit e na da folha.
    const rota = codigo('app/api/pdf/trilha/[trilha]/route.ts')
    expect(rota).toContain("podeAbrir(student, { tipo: 'kit-de-bolso' })")
    expect(rota).toContain('status: 402')
  })
})

/**
 * O Checklist da primeira semana fora.
 *
 * O que ele tem de novo não é a frase — essas o curso já ensina — e sim a
 * ORDEM: sem número de telefone não se preenche formulário, sem comprovante
 * de endereço o banco não abre a conta, sem conta o trabalho não paga. Essa
 * parte ninguém conta, e é ela que custa a primeira semana de quem chega.
 */
describe('o checklist da chegada', () => {
  it('é só de quem vai morar fora', () => {
    // Quem viaja duas semanas não abre conta no banco nem pede número de
    // contribuinte: oferecer a folha na trilha de Viagem prometeria uma coisa
    // e entregaria outra.
    expect(TRILHA_DO_CHECKLIST).toBe('morar-fora')
    expect(tarefasDaChegada('morar-fora')).toBe(ITENS_DA_CHEGADA.length)
    expect(tarefasDaChegada('viagem')).toBe(0)
    expect(tarefasDaChegada('geral')).toBe(0)
  })

  it('não inventa inglês: toda frase existe no conteúdo da trilha', () => {
    // Uma folha impressa é a última coisa que alguém confere. Se a frase não
    // está no curso, ela não foi revisada por ninguém — e é com ela que a
    // pessoa vai falar no balcão.
    const morar = TRILHAS.find(t => t.id === TRILHA_DO_CHECKLIST)!
    const escritas = frasesEscritas(morar)
    for (const frase of frasesDoChecklist()) {
      expect(escritas.has(frase), frase).toBe(true)
    }
  })

  it('cada tarefa aponta para o módulo que ensina a frase dela', () => {
    // É o caminho de volta: a pessoa riscou a linha, travou no balcão, e tem
    // onde treinar aquela frase. Apontar para o módulo errado quebra isso em
    // silêncio.
    const morar = TRILHAS.find(t => t.id === TRILHA_DO_CHECKLIST)!
    for (const item of ITENS_DA_CHEGADA) {
      const modulo = morar.modulos.find(m => m.id === item.moduloId)
      expect(modulo, item.id).toBeTruthy()
      expect(frasesEscritas({ ...morar, modulos: [modulo!] }).has(item.frase), item.id).toBe(true)
    }
  })

  it('não afirma exigência de país nenhum', () => {
    /*
     * A regra de honestidade da folha. O número que a Irlanda chama de PPS o
     * Reino Unido chama de National Insurance, e o que cada balcão exige muda
     * com o ano e com o visto. A folha pode DIZER A FRASE e avisar que a regra
     * muda; não pode afirmar o que o país pede, porque quem descobre o erro
     * descobre na fila, com o dia perdido.
     */
    /*
     * Sem `\b` nas pontas. Em JS, `\b` se apoia em [A-Za-z0-9_], e `é` não é
     * disso: `\bé obrigatório` nunca casa depois de um espaço, porque espaço
     * e `é` são os dois "não-palavra" e não há fronteira entre eles. A
     * primeira versão deste teste tinha as bordas, e a mutação que trocava
     * "É o que permite ser contratado" por "É obrigatório para ser
     * contratado" passou verde.
     */
    const proibido = /(você precisa de|é obrigat[óo]ri|é exigid|exige que|basta levar|basta apresentar|o governo pede|a lei exige|tem de levar|todo país|em qualquer país)/i
    for (const item of ITENS_DA_CHEGADA) {
      const texto = `${item.tarefa} ${item.porque} ${item.anote ?? ''} ${item.varia ?? ''}`
      expect(texto, item.id).not.toMatch(proibido)
    }
  })

  it('onde a regra muda de país, manda confirmar na fonte', () => {
    const comVaria = ITENS_DA_CHEGADA.filter(i => i.varia)
    expect(comVaria.length).toBeGreaterThanOrEqual(4)
    // Os três que mais mudam de país são os que mais custam errado.
    for (const id of ['numero', 'banco', 'clinico']) {
      const item = ITENS_DA_CHEGADA.find(i => i.id === id)!
      expect(item.varia, id).toBeTruthy()
      expect(item.varia!.toLowerCase(), id).toMatch(/muda|confirme/)
    }
  })

  it('a folha se escreve: tem o que anotar e caixa desenhada', () => {
    // O ✓ e o ☐ não existem na Helvetica do PDF — sairiam como byte de
    // controle invisível (ver lib/pdf-texto.tsx). A caixa e a linha são
    // desenhadas com borda.
    const pdf = codigo('lib/pdf-chegada.tsx')
    expect(ITENS_DA_CHEGADA.filter(i => i.anote).length).toBeGreaterThanOrEqual(4)
    expect(pdf).toContain('caixa: { width: 11, height: 11, borderWidth: 1')
    expect(pdf).toContain('anoteLinha: { borderBottomWidth: 0.7')
    expect(pdf).not.toMatch(/[☐✓✗]/)
    // Mesma regra do kit: `<Text` cru perde travessão e seta sem avisar.
    expect(pdf).not.toMatch(/<Text[\s>]/)
  })

  it('nada no texto desta folha é engolido pela impressão', () => {
    /*
     * A Helvetica do PDF só conhece o Latin-1 e DESCARTA o resto sem erro
     * (ver lib/pdf-texto.tsx): um emoji numa tarefa sairia do papel calado.
     * Na folha impressa não há segunda chance de notar, então o texto desta
     * lista nasce dentro do que a impressão desenha. O travessão e as
     * reticências continuam valendo — esses a peneira TROCA, não apaga.
     */
    const trocados = /[—–‒→←⇒“”„‘’‚…•●▪✓✗−\u00A0]/
    for (const item of ITENS_DA_CHEGADA) {
      for (const [campo, texto] of Object.entries(item)) {
        const semTroca = texto.replace(new RegExp(trocados, 'g'), '')
        const fora = [...semTroca].filter(c => c.codePointAt(0)! > 0xff)
        expect(fora, `${item.id}.${campo}: ${fora.join('')}`).toEqual([])
      }
    }
    expect([...FRASE_DO_BALCAO].filter(c => c.codePointAt(0)! > 0xff).join('')).toBe('—')
  })

  it('a rota cobra o plano antes de montar o PDF', () => {
    const rota = codigo('app/api/pdf/chegada/route.ts')
    expect(rota).toContain('await negarSeNaoPuderLerOCurso(req)')
    expect(rota).toContain("podeAbrir(student, { tipo: 'kit-de-bolso' })")
    expect(rota).toContain('status: 402')
    // Contra o `import`, e não contra a chamada: `indexOf` acharia a linha de
    // importação no topo e a ordem passaria com o portão depois do PDF.
    const montaOPdf = rota.indexOf('await renderToStream(')
    expect(montaOPdf).toBeGreaterThan(0)
    expect(rota.indexOf('await negarSeNaoPuderLerOCurso(req)')).toBeLessThan(montaOPdf)
    expect(rota.indexOf('podeAbrir(student')).toBeLessThan(montaOPdf)
    // Material pago não pode ficar em cache compartilhado.
    expect(rota).toContain("'Cache-Control': 'private, max-age=3600'")
  })

  it('o cartão aparece na trilha de morar, com o mesmo cadeado', () => {
    const mapa = codigo('app/learn/[studentId]/trilha/[trilha]/view.tsx')
    expect(mapa).toContain('{tarefasNaChegada > 0 && (')
    expect(mapa).toContain('href={`/api/pdf/chegada?s=${studentId}`}')
    expect(mapa).toContain('sub={t.chegadaSub(tarefasNaChegada)}')
    // Contado no servidor: a lista é material do plano.
    expect(mapa).not.toContain("from '@/lib/trilhas/chegada'")
    expect(codigo('app/learn/[studentId]/trilha/[trilha]/page.tsx'))
      .toContain('tarefasNaChegada={tarefasDaChegada(trilha.id)}')
  })

  it('a tela diz quantas tarefas são, nos dois idiomas', () => {
    for (const lang of ['pt-BR', 'en-US']) {
      const t = uiStrings(lang)
      expect(t.chegadaSub(ITENS_DA_CHEGADA.length), lang).toContain(String(ITENS_DA_CHEGADA.length))
      expect(t.chegadaTitulo, lang).toMatch(/PDF/)
    }
  })
})

/**
 * A folha de um momento.
 *
 * O kit inteiro tem cinquenta frases e sete páginas A5. Serve para guardar no
 * celular antes de viajar; não serve no balcão da imigração com fila atrás.
 */
describe('a folha de um momento', () => {
  it('traz só as frases daquele módulo', () => {
    for (const t of pagas) {
      for (const mod of t.modulos) {
        const grupos = frasesDoKit(t, TAMANHO_DO_MOMENTO, mod.id)
        expect(grupos.length, `${t.id}/${mod.id}`).toBeLessThanOrEqual(1)
        if (grupos.length) expect(grupos[0].modulo).toBe(mod.nome)
      }
    }
  })

  it('não passa do teto', () => {
    for (const t of pagas) {
      for (const mod of t.modulos) {
        expect(frasesDoMomento(t, mod.id).length, `${t.id}/${mod.id}`)
          .toBeLessThanOrEqual(TAMANHO_DO_MOMENTO)
      }
    }
  })

  it('todo módulo com frase escrita tem folha', () => {
    // Senão o cartão some em alguns módulos sem ninguém entender por quê.
    for (const t of pagas) {
      const comFrases = t.modulos.filter(m =>
        m.licoes.some(l => l.blocos.some(b => b.tipo === 'frases' && b.frases.length)))
      expect(comFrases.length, t.id).toBeGreaterThan(0)
      for (const mod of comFrases) {
        expect(frasesDoMomento(t, mod.id).length, `${t.id}/${mod.id}`).toBeGreaterThan(0)
      }
    }
  })

  it('não é um recorte do kit de cinquenta, é a mesma régua num pedaço', () => {
    // Recortar o kit pronto deixaria de fora as armadilhas dos módulos que
    // perderam vaga para outros: o aeroporto fica com as suas catorze
    // independentemente de quantas vagas sobraram no fim da trilha.
    for (const t of pagas) {
      const noKit = new Set(frasesDoKit(t).flatMap(g => g.frases.map(f => f.en)))
      const nasFolhas = new Set(t.modulos.flatMap(m => frasesDoMomento(t, m.id).map(f => f.en)))
      expect(tamanhoDoKit(t), t.id).toBeLessThanOrEqual(TAMANHO_DO_KIT)
      expect(nasFolhas.size, t.id).toBeGreaterThan(noKit.size)
    }
  })

  it('a armadilha vem antes, dentro da folha também', () => {
    // A regra que organiza o kit inteiro: a frase com armadilha é a que a
    // pessoa erra sob pressão, e é por ela que a folha começa.
    for (const t of pagas) {
      for (const mod of t.modulos) {
        const folha = frasesDoMomento(t, mod.id)
        const comArmadilha = folha.filter(f => f.armadilha).length
        if (!comArmadilha) continue
        expect(folha.slice(0, comArmadilha).every(f => f.armadilha), `${t.id}/${mod.id}`).toBe(true)
      }
    }
  })
})

describe('a rota da folha', () => {
  const rota = codigo('app/api/pdf/trilha/[trilha]/route.ts')

  it('o portão vem antes de olhar o parâmetro', () => {
    // Medido: aluno sem plano recebe 402 na folha; módulo inventado e módulo
    // de OUTRA trilha recebem 404.
    expect(rota).toContain('negarSeNaoPuderLerOCurso')
    expect(rota.indexOf('negarSeNaoPuderLerOCurso')).toBeLessThan(rota.indexOf("searchParams.get('modulo')"))
  })

  it('o módulo tem de ser desta trilha', () => {
    expect(rota).toContain('trilha?.modulos.find(m => m.id === moduloId)')
    expect(rota).toContain('status: 404')
  })

  it('o título e o nome do arquivo seguem o recorte', () => {
    expect(rota).toContain('const titulo = modulo ? `${trilha.nome} · ${modulo.nome}` : trilha.nome')
    expect(rota).toContain('titulo.replace(')
  })
})

/**
 * O que a tela promete sobre a folha.
 *
 * Eu escrevi "folha de uma página" antes de medir, e era falso: o kit é A5, e
 * numa A5 cabem quatro frases por página — com seis o PDF já tem duas. Em A4,
 * as catorze do aeroporto também dão duas. O recorte entrega outra coisa, que
 * é verdade: não ter de passar por cinquenta frases para achar catorze.
 */
describe('o que a tela promete sobre a folha', () => {
  it('nenhuma string promete uma página', () => {
    for (const lang of ['en-US', 'pt-BR']) {
      const t = uiStrings(lang)
      const texto = `${t.momentoTitulo('Aeroporto')} ${t.momentoSub(14)}`.toLowerCase()
      expect(texto, lang).not.toMatch(/uma p[áa]gina|one.page|single page/)
    }
  })

  it('e diz o número de frases, que é o que o recorte entrega', () => {
    expect(uiStrings('pt-BR').momentoSub(14)).toContain('14')
    expect(uiStrings('en-US').momentoSub(14)).toContain('14')
  })

  it('a tela do módulo mostra a folha e respeita o plano', () => {
    const tela = codigo('app/learn/[studentId]/trilha/[trilha]/[modulo]/view.tsx')
    expect(tela).toContain('{frasesNoMomento > 0 && (')
    expect(tela).toContain('modulo=${modulo.id}')
    expect(tela).toContain('`/learn/${studentId}/assinar`')
  })

  it('a contagem é feita no servidor, e não na tela', () => {
    // `frasesDoMomento` varre as lições do módulo: chamá-la do componente
    // cliente traria o conteúdo pago para o pacote do navegador.
    const tela = ler('app/learn/[studentId]/trilha/[trilha]/[modulo]/view.tsx')
    expect(tela).not.toContain("from '@/lib/trilhas/kit'")
    expect(codigo('app/learn/[studentId]/trilha/[trilha]/[modulo]/page.tsx'))
      .toContain('frasesDoMomento(trilha, modulo.id).length')
  })
})
