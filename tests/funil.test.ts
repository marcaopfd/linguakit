import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { semComentarios } from './sem-comentarios'

const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

/**
 * O caminho de quem decide comprar, da primeira tela até a de planos.
 *
 * Ele tinha três buracos, e os três eram da mesma família: a pessoa dizia o
 * que queria, e a tela seguinte não ficava sabendo.
 *
 *   1. A home e a landing são em português e vendem o curso de INGLÊS. Quem
 *      clicava em "Assinar" caía no cadastro com os dois cursos apagados e
 *      tinha que dizer de novo — podendo errar e criar a conta no curso de
 *      português por distração.
 *   2. Metade da seção 2 da home era o curso de português. Numa página que
 *      o visitante só entende se lê português, isso é oferecer um desvio
 *      exatamente onde ele ia começar.
 *   3. O `?next=assinar` morria no /entrar. Quem clicava em "Assinar", caía
 *      no cadastro, percebia que já tinha conta e clicava em "Entrar"
 *      desembarcava na primeira lição — longe da tela de planos que tinha
 *      pedido duas vezes.
 */

const HOME = 'app/page.tsx'
const LANDING = 'app/ingles-para-morar-fora/page.tsx'

describe('as telas que vendem inglês mandam "inglês" junto', () => {
  for (const pagina of [HOME, LANDING]) {
    it(`todo link de cadastro em ${pagina} leva o curso`, () => {
      const copy = semComentarios(ler(pagina))
      const links = [...copy.matchAll(/href=\{?['"`](\/cadastro[^'"`}]*)/g)].map(m => m[1])

      expect(links.length, 'nenhum link de cadastro — o teste perdeu o alvo').toBeGreaterThan(0)
      for (const href of links) {
        expect(href, `${pagina}: ${href}`).toContain('course=en')
      }
    })
  }

  it('e o cadastro sabe o que fazer com isso', () => {
    // Sem esta ponta o parâmetro é enfeite: a URL fica bonita e a tela
    // continua pedindo a escolha.
    const cadastro = semComentarios(ler('app/cadastro/page.tsx'))
    expect(cadastro).toContain("searchParams.get('course')")
    expect(cadastro).toContain("doLink === 'pt' || doLink === 'en' ? doLink : null")
  })

  it('e só aceita os dois cursos que existem', () => {
    // `?course=klingon` tem que cair na escolha manual, e não virar curso.
    const cadastro = semComentarios(ler('app/cadastro/page.tsx'))
    const guarda = cadastro.slice(cadastro.indexOf('const doLink'))
    expect(guarda.slice(0, 200)).toContain(': null')
  })
})

describe('a home não divide a porta com o curso de português', () => {
  const copy = semComentarios(ler(HOME))

  it('a seção da porta mostra só o cartão de inglês', () => {
    expect(copy).toContain('<CourseCardEn />')
    expect(copy).not.toContain('<CourseCards />')
    expect(copy).not.toContain('<CourseCardPt />')
  })

  it('mas quem fala inglês não fica sem caminho', () => {
    // Tirar o cartão é diferente de esconder o curso. Sobram a linha
    // discreta da seção 2 e o link do rodapé, os dois para /test?lang=pt.
    expect((copy.match(/\/test\?lang=pt/g) ?? []).length).toBeGreaterThanOrEqual(2)
  })

  it('e /test continua sendo a página das duas portas', () => {
    // É o que ELA faz: quem chega lá sem idioma escolhido tem que escolher.
    expect(semComentarios(ler('components/CoursePicker.tsx'))).toContain('<CourseCards />')
  })
})

describe('o pedido de assinar sobrevive ao desvio do login', () => {
  // O formulário mora em view.tsx: o page.tsx do /entrar virou servidor, para
  // poder olhar o cookie antes de desenhar a tela (ver o describe abaixo).
  const entrar = semComentarios(ler('app/entrar/view.tsx'))
  const cadastro = semComentarios(ler('app/cadastro/page.tsx'))

  it('o /cadastro leva o pedido consigo ao mandar para o /entrar', () => {
    expect(cadastro).toContain("paraOPlano ? '/entrar?next=assinar' : '/entrar'")
  })

  it('o /entrar lê o pedido e termina na tela do plano', () => {
    expect(entrar).toContain("searchParams.get('next') === 'assinar'")
    expect(entrar).toContain('paraOPlano ? `/learn/${data.studentId}/assinar`')
  })

  it('e sem o pedido continua indo para o curso, como sempre foi', () => {
    expect(entrar).toContain(': `/learn/${data.studentId}`)')
  })

  it('o /entrar devolve o pedido se a pessoa for criar conta', () => {
    // O desvio é nos dois sentidos: quem chega no login e descobre que não
    // tem conta volta para o cadastro, e o pedido tem que voltar junto.
    expect(entrar).toContain("paraOPlano ? '/cadastro?next=assinar&course=en' : '/cadastro'")
  })

  it('o /entrar usa Suspense, porque useSearchParams exige', () => {
    // Sem isto o build quebra na pré-renderização, e quebra só no build.
    expect(entrar).toContain('<Suspense>')
    expect(entrar).toContain('<StudentLoginInner />')
  })
})

describe('quem já está dentro não vê o formulário de entrar', () => {
  // /entrar é o start_url do atalho instalado: sem este desvio, abrir o
  // LinguaKit da tela de início do telefone pedia e-mail e senha de novo,
  // todas as vezes, com a sessão de trinta dias viva no aparelho.
  const guarda = semComentarios(ler('app/entrar/page.tsx'))

  it('o start_url do atalho é justamente esta tela', () => {
    expect(semComentarios(ler('app/manifest.ts'))).toContain("start_url: '/entrar'")
  })

  it('o page.tsx é servidor: lê o cookie e desvia', () => {
    expect(guarda).not.toContain("'use client'")
    expect(guarda).toContain('STUDENT_COOKIE')
    expect(guarda).toContain('redirect(')
  })

  it('usa a MESMA régua do /learn, senão os dois se empurram sem parar', () => {
    // /learn manda para /entrar quando podeAgirComo diz não. Se aqui a régua
    // fosse "existe cookie", um cookie vencido faria /entrar → /learn →
    // /entrar, e a pessoa ficaria presa no meio.
    expect(guarda).toContain('podeAgirComo')
    expect(semComentarios(ler('lib/student-guard.ts'))).toContain('podeAgirComo')
  })

  it('exige que o aluno exista, para não mandar ninguém a um 404', () => {
    // A régua do /learn devolve "pode seguir" quando não acha o aluno —
    // conta apagada, banco trocado. Lá o certo é o 404; aqui é o formulário.
    expect(guarda).toContain('aluno !== null')
  })

  it('leva o ?next=assinar consigo no desvio', () => {
    expect(guarda).toContain("next === 'assinar'")
    expect(guarda).toContain('/assinar`')
  })

  it('o redirect fica FORA do try, que é do banco', () => {
    // redirect() funciona lançando: dentro do try, o catch do banco engoliria
    // o próprio desvio e a pessoa veria o formulário mesmo logada.
    const corpo = guarda.slice(guarda.indexOf('export default'))
    expect(corpo.indexOf('redirect(')).toBeGreaterThan(corpo.indexOf('} catch'))
  })
})
