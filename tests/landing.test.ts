import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { numerosDoCursoGeral, numerosDoProduto } from '@/lib/numeros'
import { TRILHAS } from '@/lib/trilhas'

const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')
const pagina = ler('app/ingles-para-morar-fora/page.tsx')

/**
 * O que a página diz, sem o que ela explica sobre si.
 *
 * Os comentários do arquivo falam justamente do que foi deixado de fora
 * ("depoimento seria prova social fabricada"), então procurar essas palavras
 * no arquivo inteiro acusa o comentário em vez da copy.
 */
const semComentarios = (fonte: string) => fonte
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')

const copy = semComentarios(pagina)

/**
 * A copy de uma seção, pelos marcadores que separam as seções.
 *
 * Os marcadores são comentários JSX, então eles só existem em `pagina` — em
 * `copy` já foram embora. Recorta no arquivo inteiro e só DEPOIS tira os
 * comentários: recortar em `copy` devolve string vazia, e procurar no recorte
 * com comentários faz o teste passar lendo a explicação em vez do código.
 */
function secao(deste: string, ate: string): string {
  const de = pagina.indexOf(deste)
  const fim = pagina.indexOf(ate)
  expect(de, `marcador "${deste}" sumiu da página`).toBeGreaterThan(0)
  expect(fim, `marcador "${ate}" sumiu da página`).toBeGreaterThan(de)
  return semComentarios(pagina.slice(de, fim))
}

describe('os números do produto', () => {
  it('conta o que existe de verdade', () => {
    const n = numerosDoProduto()
    expect(n.trilhas).toBeGreaterThanOrEqual(2)
    expect(n.modulos).toBeGreaterThan(0)
    expect(n.licoes).toBeGreaterThan(0)
    expect(n.frases).toBeGreaterThan(0)
    expect(n.exercicios).toBeGreaterThan(0)
    expect(n.conversas).toBeGreaterThan(0)
    expect(n.musicas).toBeGreaterThan(0)
  })

  it('não conta a trilha que ainda não tem conteúdo', () => {
    // "Trabalhar Online" e "Vender" aparecem na home como "em breve". Contá-las
    // faria a página de vendas prometer módulos que não existem.
    const emBreve = TRILHAS.filter(t => !t.disponivel)
    expect(emBreve.length).toBeGreaterThan(0)
    expect(numerosDoProduto().trilhas).toBe(
      TRILHAS.filter(t => t.disponivel && t.id !== 'geral' && t.modulos.length > 0).length,
    )
  })

  it('bate com a soma dos módulos das trilhas escritas', () => {
    const escritas = TRILHAS.filter(t => t.disponivel && t.id !== 'geral' && t.modulos.length > 0)
    const modulos = escritas.reduce((s, t) => s + t.modulos.length, 0)
    expect(numerosDoProduto().modulos).toBe(modulos)
  })
})

describe('os números do curso geral', () => {
  it('conta exercício como exercício, e não como tudo que existe na unidade', () => {
    // A home anunciava "+1.700 exercícios". Exercício de verdade são 882; os
    // 1.700 só aparecem somando vocabulário, falas de diálogo e erros
    // comuns. Quem conta 1.700 e entrega 882 não ganha um aluno a mais —
    // perde o direito de ser levado a sério no resto da página.
    const n = numerosDoCursoGeral()
    expect(n.exercicios).toBeGreaterThan(0)
    expect(n.exercicios).toBeLessThan(n.exercicios + n.palavras + n.falas)
    expect(n.niveis).toBeGreaterThan(0)
    expect(n.unidades).toBeGreaterThan(0)
  })

  it('a home não traz número do curso cravado à mão', () => {
    // Sem comentários: o cabeçalho do arquivo EXPLICA o número errado que
    // existia ali ("a página anunciava +1.700 exercícios"), então procurar no
    // arquivo inteiro acusa a explicação em vez da copy. Foi exatamente o que
    // aconteceu na primeira versão deste teste.
    const home = ler('app/page.tsx')
    const copyDaHome = home
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

    // O defeito que isto guarda é o que de fato aconteceu: um número escrito
    // na copy, o conteúdo muda (ou nunca bateu), e a página mente.
    expect(copyDaHome).not.toMatch(/1\.?700/)
    // A contagem é lida do currículo, e a procura é na COPY, não no arquivo
    // todo: o cabeçalho cita `numerosDoCursoGeral()` ao explicar o número
    // antigo, e durante um tempo este teste passou por causa dessa citação,
    // não da chamada. É a terceira vez que uma rede deste projeto lê prosa
    // achando que lia código.
    expect(copyDaHome).toMatch(/numerosDoCursoGeral\(/)
  })

  it('a home conta o curso que ela VENDE, que é o de inglês', () => {
    /**
     * `numerosDoCursoGeral()` contava `MODULES` — o currículo de PORTUGUÊS
     * para quem fala inglês. Quem lê é a home, que é em português, se chama
     * "Aprenda inglês sozinho" e vende o curso de INGLÊS: ela anunciava 882
     * exercícios e 550 palavras quando o curso que vende tem 1250 e 650.
     *
     * Erro que não gera reclamação — promete MENOS do que entrega —, e por
     * isso ia ficar ali para sempre.
     */
    const pt = numerosDoCursoGeral('pt')
    const en = numerosDoCursoGeral('en')
    expect(en.exercicios).not.toBe(pt.exercicios)
    expect(ler('app/page.tsx')).toContain("numerosDoCursoGeral('en')")
  })
})

describe('a página de vendas', () => {
  it('não traz número cravado à mão no texto', () => {
    // O defeito que isto guarda: alguém escreve "19 módulos" na copy, o
    // conteúdo cresce, e a página passa a mentir sem ninguém reler.
    const corpo = pagina.slice(pagina.indexOf('export default function'))
    const cravados = corpo.match(/>\s*\d{2,}\s+(módulos|lições|frases|exercícios|conversas|músicas)/g) ?? []
    expect(cravados).toEqual([])
    expect(corpo).toContain('numerosDoProduto()')
  })

  it('lê as situações do próprio conteúdo, e não de uma lista paralela', () => {
    expect(pagina).toContain("TRILHAS.find(t => t.id === 'viagem')")
    expect(pagina).toContain("TRILHAS.find(t => t.id === 'morar-fora')")
    expect(pagina).toContain('m.consegue')
  })

  it('não inventa prova social', () => {
    /**
     * O produto ainda não tem aluno pagante. Depoimento escrito por nós seria
     * review fabricada — e, vendendo para quem vai mudar de país, a confiança
     * é o ativo.
     *
     * A rede é grosseira de propósito, e já cobrou por isso: a seção "Quem
     * fez isso" nasceu com a frase "não tem depoimento nesta página", que diz
     * exatamente o contrário do que o teste procura, e o teste quebrou. A
     * frase foi reescrita, e não o teste. Uma rede que sabe distinguir "tem
     * depoimento" de "não tem depoimento" é uma rede que um dia deixa passar
     * o depoimento de verdade.
     */
    for (const palavra of ['depoimento', 'Depoimento', 'alunos satisfeitos', 'estrelas']) {
      expect(copy, palavra).not.toContain(palavra)
    }
  })

  it('a prova social que ela TEM é a história de quem escreveu, e é verificável', () => {
    /**
     * O que substituiu o depoimento: a seção "Quem fez isso". Ela não é copy
     * solta — o currículo que ela conta é o mesmo que está no comentário de
     * `lib/trilhas/morar-fora.ts`, e é a razão declarada de os módulos de
     * cozinha, obra e delivery existirem.
     */
    expect(copy).toContain('Quem fez isso')
    expect(copy).toContain('LEGAL.responsavel')
    expect(ler('lib/trilhas/morar-fora.ts')).toMatch(/lavou prato antes de virar chef/)
    expect(copy).toMatch(/lavei prato antes de virar chef/)
  })

  it('não usa urgência falsa', () => {
    for (const truque of ['últimas vagas', 'Últimas vagas', 'oferta expira', 'countdown', 'restam apenas', 'de R$']) {
      expect(copy, truque).not.toContain(truque)
    }
  })

  it('tem o que o Google precisa para entender a página', () => {
    expect(pagina).toContain('export const metadata')
    expect(pagina).toContain('alternates: { canonical:')
    expect(pagina).toContain("'@type': 'FAQPage'")
    expect(pagina).toContain("'@type': 'Course'")
    // Uma h1 só, com a palavra que a pessoa digita na busca.
    expect((pagina.match(/<h1/g) ?? []).length).toBe(1)
    expect(pagina).toMatch(/Inglês para quem[\s\S]{0,40}morar fora/)
  })

  it('tem dois destinos, um por decisão, e nunca os dois lado a lado', () => {
    /**
     * ISTO MUDOU, e vale dizer por quê.
     *
     * A regra antiga era "um destino só, repetido": o teste de nível, grátis.
     * Ela vinha da ideia certa de que duas ofertas competindo derrubam a
     * conversão — mas aqui tinha virado outra coisa. A seção do preço
     * mostrava R$ 149, R$ 19,90, a comparação com aula particular... e nenhum
     * botão. Quem lia aquilo, decidia comprar e procurava onde clicar
     * encontrava, logo abaixo, um convite para fazer um teste de graça.
     *
     * Não são duas ofertas competindo: são dois momentos. Quem ainda não
     * decidiu tem o teste, que é o botão do topo e o do fim. Quem acabou de
     * ver o preço e decidiu tem "Assinar agora", e só ali.
     */
    const ctas = pagina.match(/className="lp-cta"/g) ?? []
    expect(ctas.length).toBeGreaterThanOrEqual(2)
    expect(pagina).toContain('/test?lang=en')

    // O botão de compra existe, leva ao cadastro já sabendo o curso e o
    // destino, e mora na seção do preço — não em qualquer lugar.
    const preco = secao('8. O preço', '9. Objeções')
    expect(preco).toContain('/cadastro?next=assinar&course=en')
    /*
     * UM BOTÃO, e conta-se botão: `href=`.
     *
     * A conta antes era de toda ocorrência do endereço no arquivo, e passou
     * a acusar o JSON-LD — o `offers` do schema aponta para o mesmo lugar e
     * precisa apontar, porque é o endereço onde se compra. Mas dado
     * estruturado não é botão: ninguém clica nele, e ele não disputa a
     * atenção de quem está lendo o preço. Contar `href=` mantém a regra que
     * importa (um segundo "Assinar agora" em qualquer seção derruba o
     * teste) sem confundir a página com o que a página diz de si.
     */
    expect((pagina.match(/href="\/cadastro\?next=assinar/g) ?? []).length).toBe(1)

    // E o `?next=assinar` não é enfeite: o cadastro sabe o que fazer com ele.
    expect(ler('app/cadastro/page.tsx')).toContain("searchParams.get('next') === 'assinar'")
    expect(ler('app/cadastro/page.tsx')).toContain("searchParams.get('course')")
  })

  it('o botão de compra vem com a garantia legal do lado', () => {
    // Decreto 7.962/2013 e CDC art. 49: o prazo de arrependimento tem que
    // estar onde a pessoa decide, e não escondido numa página de termos.
    const preco = secao('8. O preço', '9. Objeções')
    expect(preco).toMatch(/7 dias corridos/)
    expect(preco).toMatch(/artigo 49/)
    expect(preco).toContain('/reembolso')
  })

  it('está aberta ao público e listada para busca', () => {
    const proxy = ler('proxy.ts')
    const publicas = proxy.slice(proxy.indexOf('const PUBLIC_EXACT'), proxy.indexOf('function isUnder'))
    expect(publicas).toContain("'/ingles-para-morar-fora'")
    expect(ler('app/robots.ts')).toContain('/ingles-para-morar-fora')
    // A lista de páginas saiu para lib/sitemap.ts, que é pura e tem teste;
    // app/sitemap.ts hoje só lê as dúvidas no banco e junta as duas metades.
    expect(ler('lib/sitemap.ts')).toContain('/ingles-para-morar-fora')
  })

  it('tem porta a partir da home', () => {
    expect(ler('app/page.tsx')).toContain('/ingles-para-morar-fora')
  })
})
