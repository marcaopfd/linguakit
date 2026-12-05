import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { semComentarios } from './sem-comentarios'
import {
  LIMITE_DO_ENDERECO, LIMITE_PERGUNTA, MINIMO_PERGUNTA,
  apelidoDoTexto, enderecoDaDuvida, estadoDaDuvida, idDoEndereco, limparPergunta,
  perguntaPublica, podePublicar, recadoDoProblema,
} from '@/lib/duvidas'
import { linhasDasDuvidas, paginasFixas } from '@/lib/sitemap'

const ler = (f: string) => readFileSync(f, 'utf8')
const codigo = (f: string) => semComentarios(ler(f))

describe('limpar a pergunta', () => {
  it('junta o espaço que vem de texto colado', () => {
    const r = limparPergunta('  Como    se diz\n\n"obrigado"\tna Irlanda?  ')
    expect(r.ok && r.texto).toBe('Como se diz "obrigado" na Irlanda?')
  })

  it('recusa texto vazio e o que não é texto', () => {
    for (const ruim of ['', '   ', null, undefined, 42, {}]) {
      const r = limparPergunta(ruim)
      expect(r.ok, String(ruim)).toBe(false)
    }
  })

  it('recusa o teste de teclado', () => {
    const r = limparPergunta('asd')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.erro).toBe('curta')
  })

  it('corta no limite em vez de recusar', () => {
    // Recusar apagaria o que a pessoa acabou de escrever.
    const r = limparPergunta('a'.repeat(LIMITE_PERGUNTA + 500))
    expect(r.ok && r.texto.length).toBe(LIMITE_PERGUNTA)
  })

  it('explica o problema em português, sem jargão', () => {
    expect(recadoDoProblema('curta')).toContain(String(MINIMO_PERGUNTA))
    expect(recadoDoProblema('vazia')).toMatch(/Escreva/)
  })
})

describe('o que pode ir ao ar', () => {
  it('não publica pergunta sem resposta', () => {
    // Deixaria no site uma dúvida em aberto assinada pelo produto: a prova
    // contrária da que a página quer dar.
    expect(podePublicar({ answer: null })).toBe(false)
    expect(podePublicar({ answer: '   ' })).toBe(false)
    expect(podePublicar({ answer: 'Dá sim, e funciona assim…' })).toBe(true)
  })

  it('publica a versão revisada quando ela existe', () => {
    const d = { text: 'Moro na Rua X, 123 e queria saber...', publishedText: 'Queria saber...' }
    expect(perguntaPublica(d)).toBe('Queria saber...')
  })

  it('cai no original quando não há versão revisada', () => {
    expect(perguntaPublica({ text: 'A dúvida', publishedText: null })).toBe('A dúvida')
    expect(perguntaPublica({ text: 'A dúvida', publishedText: '   ' })).toBe('A dúvida')
  })
})

describe('o estado da dúvida', () => {
  it('diz onde ela está, para a tela não prometer o que não houve', () => {
    expect(estadoDaDuvida({ answer: null, published: false })).toBe('esperando')
    expect(estadoDaDuvida({ answer: 'resposta', published: false })).toBe('respondida')
    expect(estadoDaDuvida({ answer: 'resposta', published: true })).toBe('publicada')
    // Publicada sem resposta não existe; se o banco trouxer isso, é "esperando".
    expect(estadoDaDuvida({ answer: null, published: true })).toBe('esperando')
  })
})


/**
 * O endereço de cada dúvida.
 *
 * `/duvidas` é uma página só com todas as respostas, e isso serve a quem já
 * está lá. Quem está no Google tem UMA pergunta, e uma página com trinta
 * respostas disputa as trinta buscas com um título só.
 */
describe('o endereço de uma dúvida', () => {
  it('tira acento, maiúscula e pontuação', () => {
    expect(apelidoDoTexto('Como se diz "obrigado" na Irlanda?'))
      .toBe('como-se-diz-obrigado-na-irlanda')
    expect(apelidoDoTexto('Preciso de comprovante de endereço?'))
      .toBe('preciso-de-comprovante-de-endereco')
  })

  it('corta em palavra inteira, nunca no meio', () => {
    // `...sem-comprova` num endereço parece erro, e é o que um slice cru dá.
    const longo = apelidoDoTexto(
      'Como abrir uma conta em banco na Irlanda sem comprovante de endereço fixo e sem contrato',
    )
    expect(longo.length).toBeLessThanOrEqual(LIMITE_DO_ENDERECO)
    expect(longo.endsWith('-')).toBe(false)
    // O último pedaço é uma palavra que existe no texto, e não um toco dela.
    const ultima = longo.split('-').pop() as string
    expect('como abrir uma conta em banco na irlanda sem comprovante de endereco fixo'.split(' '))
      .toContain(ultima)
  })

  it('o id vai no fim, e é por ele que a página é achada', () => {
    const d = { id: 'cm3x9ab0001', text: 'Como se diz obrigado?', publishedText: null }
    expect(enderecoDaDuvida(d)).toBe('como-se-diz-obrigado-cm3x9ab0001')
    expect(idDoEndereco(enderecoDaDuvida(d))).toBe('cm3x9ab0001')
  })

  it('a revisão do professor muda o endereço bonito e não quebra a página', () => {
    // O endereço vem de `publishedText` quando ele existe — e o id continua no
    // fim, então o link antigo acha a dúvida e manda para o novo.
    const cru = { id: 'cm3x9ab0002', text: 'Moro na Rua X, 123 e queria saber do visto', publishedText: null }
    const revisado = { ...cru, publishedText: 'Queria saber do visto' }
    expect(enderecoDaDuvida(cru)).not.toBe(enderecoDaDuvida(revisado))
    expect(idDoEndereco(enderecoDaDuvida(cru))).toBe(cru.id)
    expect(idDoEndereco(enderecoDaDuvida(revisado))).toBe(cru.id)
  })

  it('o id sobrevive a qualquer texto de pergunta', () => {
    const textos = [
      'Pergunta normal mesmo',
      'E se o número for 2024?',
      'Com-hífen-no-meio e mais',
      '???',
      'ÁÉÍÓÚ àèìòù çñ',
      'Quanto custa — em euros — o aluguel?',
      'a',
    ]
    for (const text of textos) {
      const d = { id: 'cm3x9ab0003', text, publishedText: null }
      expect(idDoEndereco(enderecoDaDuvida(d)), text).toBe(d.id)
    }
  })

  it('pergunta sem nenhuma letra não gera endereço começando com hífen', () => {
    const d = { id: 'cm3x9ab0004', text: '?!?!', publishedText: null }
    expect(enderecoDaDuvida(d)).toBe('cm3x9ab0004')
  })

  it('endereço sem id nenhum não vira busca no banco', () => {
    // Quem chama trata string vazia como "não existe", e não como
    // "mostre alguma coisa".
    expect(idDoEndereco('')).toBe('')
  })
})

describe('a página de uma dúvida só', () => {
  const fonte = codigo('app/duvidas/[slug]/page.tsx')

  it('não existe antes de o professor publicar', () => {
    // 404, e não "página vazia": enquanto não foi publicada, a dúvida é de
    // quem perguntou e de mais ninguém.
    expect(fonte).toContain('published: true')
    expect(fonte).toContain('answer: { not: null }')
    expect(fonte).toContain('notFound()')
  })

  it('não seleciona nada de quem perguntou', () => {
    // Nem nome, nem e-mail, nem o id do aluno. A pessoa mandou uma dúvida,
    // não um depoimento. A consulta é a garantia, não a tela.
    const consulta = fonte.slice(fonte.indexOf('prisma.question.findFirst'), fonte.indexOf('}))'))
    for (const proibido of ['student', 'email', 'name', 'studentId']) {
      expect(consulta, proibido).not.toContain(proibido)
    }
  })

  it('um conteúdo, um endereço', () => {
    // O id no fim é o que acha a página, então QUALQUER texto antes dele a
    // abriria: dez endereços para a mesma resposta é conteúdo duplicado, e é
    // como se põe texto de estranho na URL de uma página nossa.
    expect(fonte).toContain('redirect(`/duvidas/${certo}`)')
    expect(fonte).toContain('alternates: { canonical: canonica }')
  })

  it('declara QAPage, e não FAQPage', () => {
    // FAQPage é para uma página com VÁRIAS perguntas, que é o que /duvidas é.
    // Aqui é uma pergunta com a resposta de quem escreveu o curso.
    expect(fonte).toContain("'@type': 'QAPage'")
    expect(fonte).not.toContain('FAQPage')
    // E o JSON-LD passa pelo escape, como o da lista: o texto é de aluno.
    expect(fonte).toContain('jsonLdSeguro(jsonLd)')
  })

  it('a lista leva a cada uma delas', () => {
    const lista = codigo('app/duvidas/page.tsx')
    expect(lista).toContain('href={`/duvidas/${enderecoDaDuvida(d)}`}')
    // A âncora antiga continua, para os links que já existem.
    expect(lista).toContain('id={d.id}')
  })
})

describe('as dúvidas no sitemap', () => {
  const uma = (answeredAt: Date | null) => ({
    id: 'cm3x9ab0005', text: 'Como se diz obrigado?', publishedText: null, answeredAt,
  })

  it('cada dúvida publicada tem a sua linha', () => {
    const [linha] = linhasDasDuvidas([uma(new Date('2026-11-20T10:00:00Z'))])
    expect(linha.url).toContain('/duvidas/como-se-diz-obrigado-cm3x9ab0005')
  })

  it('só tem data quem tem uma data de verdade — a da resposta', () => {
    // O mesmo critério das páginas legais: `lastModified: now` em tudo é
    // informação errada que não serve para nada.
    const respondida = new Date('2026-11-20T10:00:00Z')
    expect(linhasDasDuvidas([uma(respondida)])[0].lastModified).toBe(respondida)
    expect(linhasDasDuvidas([uma(null)])[0].lastModified).toBeUndefined()
  })

  it('a lista continua tendo prioridade maior que cada dúvida', () => {
    // A lista é a porta: ela leva a todas, e é ela que eu quero que o robô
    // rastreie primeiro.
    const hub = paginasFixas().find(p => p.url.endsWith('/duvidas'))
    expect(hub?.priority).toBeGreaterThan(linhasDasDuvidas([uma(null)])[0].priority as number)
  })

  it('o arquivo final só pede as publicadas, e não cai se o banco não responder', () => {
    const app = codigo('app/sitemap.ts')
    expect(app).toContain('published: true')
    expect(app).toContain('catch(() => [])')
    // Sem `revalidate`, sitemap.ts é cacheado no build e uma dúvida publicada
    // hoje só apareceria no próximo deploy (doc do Next 16).
    expect(app).toContain('export const revalidate')
  })
})
