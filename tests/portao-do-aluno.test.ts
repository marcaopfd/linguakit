import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { podeAgirComo } from '@/lib/student-auth'
import { semComentarios } from './sem-comentarios'

/**
 * Uma régua só para agir como o aluno.
 *
 * `podeAgirComo` estava certa desde que foi escrita e era consultada por três
 * rotas de nove. As outras liam o studentId do corpo ou da query e confiavam
 * nele. O preço disso não era teórico: `GET /api/students/<id>` devolvia nome,
 * E-MAIL, plano, data de renovação, resultado do teste e histórico de aulas
 * sem conferir nada — e o id circula em histórico de navegador, print e grupo
 * de WhatsApp.
 *
 * Este teste guarda as duas metades, porque fechar só uma teria sido pior que
 * não mexer: que toda rota que age sobre um aluno pergunta ao portão, E que
 * quem não tem senha continua entrando pelo link, que é a única credencial
 * de quem chegou pelo teste de nível.
 */

const API = join(process.cwd(), 'app/api')

function arquivosDeRota(dir: string): string[] {
  const achados: string[] = []
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome)
    if (statSync(caminho).isDirectory()) achados.push(...arquivosDeRota(caminho))
    else if (nome === 'route.ts') achados.push(caminho)
  }
  return achados
}

/**
 * As rotas que NÃO devem perguntar ao portão, e por quê.
 *
 * Quase todas são como se consegue uma sessão: exigir sessão nelas tranca a
 * porta por fora. Esta lista é curta de propósito — é ela que um dia explica
 * por que uma rota ficou aberta.
 */
const ABERTAS: Record<string, string> = {
  'student/login': 'é como se entra',
  'student/signup': 'é como a conta nasce',
  'student/claim': 'é como um link vira conta',
  'student/password': 'define a senha; é guardada pela própria senha antiga ou pela sessão',
  'student/recovery': 'é a saída de quem perdeu a senha',
  'student/recovery/reset': 'idem, com o código na mão',
  'student/me': 'não recebe studentId: só devolve quem a sessão diz que é',
  results: 'o POST é a entrega do teste de nível, de quem ainda não tem conta',
  'webhook/kiwify': 'quem chama é a Kiwify, com assinatura HMAC',
  'students/[id]': 'portão duplo: professor OU o próprio aluno — conferido à parte',
}

function etiqueta(caminho: string): string {
  return caminho.replace(API + '/', '').replace('/route.ts', '')
}

describe('o portão do aluno', () => {
  const rotas = arquivosDeRota(API)

  it('acha as rotas', () => {
    expect(rotas.length).toBeGreaterThan(10)
  })

  it('toda rota que recebe um studentId pergunta ao portão', () => {
    const faltando: string[] = []

    for (const caminho of rotas) {
      const nome = etiqueta(caminho)
      if (nome in ABERTAS) continue

      const codigo = semComentarios(readFileSync(caminho, 'utf-8'))
      // Recebe um studentId de FORA (corpo ou query)? Então age em nome de
      // alguém, e precisa conferir se pode.
      // `?s=<id>` conta igual: é o mesmo id com nome curto, e é assim que os
      // PDFs do curso o recebem.
      const recebeId = /studentId.*=.*(req\.json|searchParams)|(req\.json|searchParams)[\s\S]{0,200}studentId/.test(codigo)
        || /searchParams\.get\('s'\)/.test(codigo)
      if (!recebeId) continue

      const PORTOES = [
        'negarSeNaoForOAluno',
        'negarSeNaoPuderLerOCurso',
        'podeAgirComo',
        'requireTeacher',
      ]
      if (!PORTOES.some(portao => codigo.includes(portao))) {
        faltando.push(nome)
      }
    }

    expect(faltando, `\nrotas que confiam no link sem perguntar:\n  ${faltando.join('\n  ')}\n`).toEqual([])
  })

  it('a rota que devolve o e-mail está guardada', () => {
    // A que pagava a conta. Guardada pelos DOIS: o professor lê qualquer
    // aluno, o aluno lê a si mesmo.
    const codigo = semComentarios(readFileSync(join(API, 'students/[id]/route.ts'), 'utf-8'))
    expect(codigo).toContain('isTeacher')
    expect(codigo).toContain('negarSeNaoForOAluno')
    expect(codigo).toContain('email: true')
  })
})

const sessao = (studentId: string, geracao = 1) => ({ studentId, geracao })

describe('quem não pode ser trancado para fora', () => {
  it('quem não tem senha entra pelo link, sempre', () => {
    // Quem chegou pelo teste de nível não tem conta. O link /learn/<id> é a
    // única credencial que existe, e tirá-la tiraria o curso de quem está
    // estudando hoje.
    expect(podeAgirComo({ sessao: null, studentId: 'a1', temSenha: false, geracaoAtual: 1 })).toBe(true)
    expect(podeAgirComo({ sessao: sessao('outro'), studentId: 'a1', temSenha: false, geracaoAtual: 1 })).toBe(true)
  })

  it('quem tem senha e sessão entra', () => {
    expect(podeAgirComo({ sessao: sessao('a1'), studentId: 'a1', temSenha: true, geracaoAtual: 1 })).toBe(true)
  })

  it('quem tem senha e não tem sessão não entra pelo link', () => {
    // É o ponto inteiro: o link circula, o que a pessoa escreve é dela.
    expect(podeAgirComo({ sessao: null, studentId: 'a1', temSenha: true, geracaoAtual: 1 })).toBe(false)
    expect(podeAgirComo({ sessao: sessao('outro'), studentId: 'a1', temSenha: true, geracaoAtual: 1 })).toBe(false)
  })

  it('a página do portal manda essa pessoa para /entrar, e não para uma tela quebrada', () => {
    // Sem este desvio o buraco mudaria de lugar: a pessoa estudaria e cada
    // gravação seria recusada em silêncio.
    const pagina = readFileSync(join(process.cwd(), 'app/learn/[studentId]/page.tsx'), 'utf-8')
    expect(semComentarios(pagina)).toContain('precisaEntrarNaConta')
    expect(semComentarios(pagina)).toContain("redirect('/entrar')")
  })

  it('TODA página do aluno desvia, e não só o portal', () => {
    // A queixa que começou isto foi "a regra vale em 4 de 9 rotas". Guardar só
    // o portal repetiria o mesmo erro numa camada acima: bastaria um link
    // direto para /revisar ou /praticar para contornar o desvio, e a pessoa
    // estudaria com cada gravação recusada em silêncio.
    const raiz = join(process.cwd(), 'app/learn/[studentId]')
    const paginas: string[] = []
    const andar = (dir: string) => {
      for (const nome of readdirSync(dir)) {
        const caminho = join(dir, nome)
        if (statSync(caminho).isDirectory()) andar(caminho)
        else if (nome === 'page.tsx') paginas.push(caminho)
      }
    }
    andar(raiz)

    expect(paginas.length, 'não achei as páginas do aluno').toBeGreaterThan(10)

    // A CHAMADA, não o identificador: a primeira versão disto procurava
    // "precisaEntrarNaConta" e passava feliz com a linha de import sozinha.
    // Tirei o desvio de uma página para conferir, e o teste não acusou nada.
    const chama = /precisaEntrarNaConta\([^)]*\)\)\s*redirect\(\s*'\/entrar'\s*\)/
    const desprotegidas = paginas
      .filter(c => !chama.test(semComentarios(readFileSync(c, 'utf-8'))))
      .map(c => c.replace(raiz + '/', ''))

    expect(desprotegidas, `\npáginas sem o desvio:\n  ${desprotegidas.join('\n  ')}\n`).toEqual([])
  })

  it('a tela não confunde "sem acesso" com "não carregou"', () => {
    const view = semComentarios(readFileSync(join(process.cwd(), 'app/learn/[studentId]/view.tsx'), 'utf-8'))
    expect(view).toContain('precisaEntrar')
    expect(view).toContain('403')
  })
})
