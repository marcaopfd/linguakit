import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { jsonLdSeguro } from '@/lib/json-ld'
import { destinoSeguro } from '@/lib/destino'

const raiz = process.cwd()

describe('o JSON-LD não vira código', () => {
  /**
   * O buraco: /duvidas monta um FAQPage com as perguntas que os ALUNOS
   * escrevem, e jogava `JSON.stringify` cru dentro de um `<script>`. O
   * navegador fecha esse bloco na primeira ocorrência de `</script`, sem
   * ligar para aspas nem para JSON — então uma pergunta era um caminho para
   * rodar código na nossa página, para todo mundo que abrisse a lista.
   */
  it('fecha a porta do </script>', () => {
    const veneno = { name: '</script><script>alert(1)</script>' }
    const saida = jsonLdSeguro(veneno)
    expect(saida).not.toContain('</script')
    expect(saida).not.toContain('<')
    expect(saida).not.toContain('>')
  })

  it('fecha <!-- também, que igualmente encerra o bloco', () => {
    expect(jsonLdSeguro({ a: '<!--' })).not.toContain('<')
  })

  it('escapa & para o escape não poder ser desfeito por entidade', () => {
    expect(jsonLdSeguro({ a: '&lt;' })).not.toContain('&')
  })

  it('o texto volta inteiro depois do parse — escapar não pode mudar o dado', () => {
    const original = { name: 'Como digo </script> e "aspas" & < > em inglês?' }
    expect(JSON.parse(jsonLdSeguro(original))).toEqual(original)
  })

  it('aguenta acento, emoji e separador de linha do JavaScript', () => {
    const original = { a: 'ação 🇧🇷', b: 'quebra aqui', c: 'e aqui' }
    const saida = jsonLdSeguro(original)
    expect(saida).not.toContain(' ')
    expect(saida).not.toContain(' ')
    expect(JSON.parse(saida)).toEqual(original)
  })

  it('as duas páginas que imprimem JSON-LD usam o escape', () => {
    for (const arquivo of ['app/duvidas/page.tsx', 'app/ingles-para-morar-fora/page.tsx']) {
      const texto = readFileSync(join(raiz, arquivo), 'utf-8')
      expect(texto, arquivo).toContain('jsonLdSeguro(jsonLd)')
      // A forma crua não pode voltar a existir nesses arquivos.
      expect(texto, arquivo).not.toContain('__html: JSON.stringify(jsonLd)')
    }
  })
})

describe('o ?from= do login não leva para fora', () => {
  /**
   * Sem conferir, `/login?from=https://site-falso.com` mandava o professor
   * para fora do domínio no instante seguinte a digitar a senha — que é
   * exatamente quando ele digitaria de novo numa tela parecida.
   */
  it('recusa endereço absoluto', () => {
    expect(destinoSeguro('https://site-falso.com')).toBe('/painel')
    expect(destinoSeguro('http://site-falso.com')).toBe('/painel')
  })

  it('recusa //host, que o navegador lê como absoluto', () => {
    // O caso que um `startsWith("/")` sozinho deixa passar.
    expect(destinoSeguro('//site-falso.com')).toBe('/painel')
    expect(destinoSeguro('/\\site-falso.com')).toBe('/painel')
  })

  it('recusa vazio e ausente', () => {
    expect(destinoSeguro(null)).toBe('/painel')
    expect(destinoSeguro('')).toBe('/painel')
    expect(destinoSeguro(undefined)).toBe('/painel')
  })

  it('deixa passar caminho de dentro, que é para o que serve', () => {
    expect(destinoSeguro('/painel/duvidas')).toBe('/painel/duvidas')
    expect(destinoSeguro('/students/abc?x=1')).toBe('/students/abc?x=1')
  })
})

describe('o pixel não entra nas telas privadas', () => {
  /**
   * `fbq('track','PageView')` manda a URL para o Meta, e a URL do portal é
   * `/learn/<id>` — esse id É a credencial do aluno. Entregá-lo a um
   * terceiro é entregar a conta.
   */
  const fonte = readFileSync(join(raiz, 'components/PixelDoMeta.tsx'), 'utf-8')

  it('conhece as quatro áreas privadas', () => {
    for (const area of ['/learn', '/painel', '/students', '/login']) {
      expect(fonte).toContain(`'${area}'`)
    }
  })

  it('decide pelo caminho da página, e sai antes de renderizar o script', () => {
    expect(fonte).toContain('usePathname')
    const guarda = fonte.indexOf('PRIVADAS.some')
    const script = fonte.indexOf('<Script id="meta-pixel"')
    expect(guarda, 'não achei a guarda').toBeGreaterThan(-1)
    // A guarda tem de vir ANTES do script no fluxo — e medi pela posição da
    // chamada, não pelo nome da constante, que aparece na declaração lá em
    // cima. Já errei exatamente assim neste projeto.
    expect(guarda).toBeLessThan(script)
  })
})

describe('os cabeçalhos de segurança estão configurados', () => {
  const config = readFileSync(join(raiz, 'next.config.ts'), 'utf-8')

  it('o portal manda no-referrer', () => {
    expect(config).toContain("'/learn/:path*'")
    expect(config).toContain("value: 'no-referrer'")
  })

  it('não anuncia o framework', () => {
    expect(config).toContain('poweredByHeader: false')
  })
})

describe('trocar a senha exige a senha atual de quem já tem uma', () => {
  /**
   * Antes a sessão bastava. Isso transformava um cookie emprestado — o
   * celular destravado, o computador da biblioteca — numa tomada de conta
   * permanente: trocava a senha e o dono perdia o acesso sem nunca ter dado
   * a senha a ninguém.
   */
  const rota = readFileSync(join(raiz, 'app/api/student/password/route.ts'), 'utf-8')

  it('a sessão sozinha não autoriza quem já tem senha', () => {
    // A regra antiga, que não pode voltar: bastava `temSessao`.
    expect(rota).not.toContain('if (!temSessao && !senhaConfere)')
    expect(rota).toContain('const temSenha = student.password !== null')
    expect(rota).toContain('temSenha ? senhaConfere : (temSessao || senhaConfere)')
  })

  it('quem ainda não tem senha continua podendo criar a primeira', () => {
    // Sem isto o cadastro quebraria: não há segredo anterior para provar.
    expect(rota).toMatch(/temSessao \|\| senhaConfere/)
  })

  it('a tela manda a senha atual junto', () => {
    const tela = readFileSync(join(raiz, 'app/learn/[studentId]/conta/view.tsx'), 'utf-8')
    expect(tela).toContain('JSON.stringify({ studentId, atual, nova })')
  })
})

describe('as páginas do painel conferem por conta própria', () => {
  /**
   * O proxy barra /painel e /students, mas a doc do Next diz que ele é
   * checagem OTIMISTA. As rotas de API já conferiam; as páginas dependiam
   * inteiramente de o matcher continuar casando.
   */
  for (const arquivo of [
    'app/painel/page.tsx',
    'app/painel/duvidas/page.tsx',
    'app/students/[id]/page.tsx',
  ]) {
    it(`${arquivo} chama precisaSerProfessor`, () => {
      expect(readFileSync(join(raiz, arquivo), 'utf-8')).toContain('await precisaSerProfessor(')
    })
  }
})
