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

  it('e `avisarPixel` confere o consentimento guardado, não só se `fbq` existe', () => {
    /*
     * REVOGAR NÃO DESFAZ O QUE JÁ CARREGOU: desmontar o `<Script>` não apaga
     * `window.fbq` da página. A pessoa aceita, navega, vai à política, clica
     * em "alterar minha escolha", responde "Recusar" — e o próximo clique em
     * "assinar" ainda mandava `Lead` para o Meta. Medido no navegador: com a
     * conferência desligada o evento sai mesmo com `resposta: 'recusado'`.
     *
     * Art. 8º, §5º da LGPD: o consentimento é revogável, e revogar tem de
     * valer na hora (ver lib/consentimento.ts).
     */
    const corpo = fonte.slice(fonte.indexOf('export function avisarPixel'))
    const confere = corpo.indexOf('podeRastrear(lerEstado(')
    const dispara = corpo.indexOf("window.fbq?.('track', evento")
    expect(confere, 'não achei a conferência de consentimento').toBeGreaterThan(-1)
    expect(confere).toBeLessThan(dispara)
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
    /*
     * A LISTA DE ALUNOS faltava nesta lista, e é a tela com mais coisa
     * atrás: nome, e-mail, plano, data de renovação, resultado do teste e o
     * histórico de aulas de TODOS os alunos, e os pagamentos sem dono. Ela
     * é `'use client'` de ponta a ponta — a lista é toda interativa — e um
     * componente de cliente não pode `await` nada, então o portão dela mora
     * num layout, que é de servidor e envolve a página.
     */
    'app/students/layout.tsx',
  ]) {
    it(`${arquivo} chama precisaSerProfessor`, () => {
      expect(readFileSync(join(raiz, arquivo), 'utf-8')).toContain('await precisaSerProfessor(')
    })
  }

  it('e a lista de alunos é de cliente, que é por que o portão dela está no layout', () => {
    // Se um dia ela virar página de servidor, o portão pode ir para dentro
    // dela — mas aí este teste cai e alguém lembra de mover.
    expect(readFileSync(join(raiz, 'app/students/page.tsx'), 'utf-8').trimStart())
      .toMatch(/^'use client'/)
  })
})

describe('o código de recuperação também exige a senha', () => {
  /**
   * Era o desvio da proteção acima, e desfazia-a inteira. Um código de
   * recuperação troca a senha SEM SABER a antiga (recovery/reset), e esta
   * rota o entregava a quem tivesse só o cookie. Ou seja: o caminho que
   * /api/student/password nega — celular destravado, computador da
   * biblioteca — estava aberto numa porta ao lado, em três chamadas.
   */
  const rota = readFileSync(join(raiz, 'app/api/student/recovery/route.ts'), 'utf-8')

  it('a sessão sozinha não gera código para quem já tem senha', () => {
    expect(rota).not.toContain('if (!temSessao && !senhaConfere)')
    expect(rota).toContain('const temSenha = student.password !== null')
    expect(rota).toContain('temSenha ? senhaConfere : (temSessao || senhaConfere)')
  })

  it('e a tela não diz mais que dá para deixar em branco', () => {
    const tela = readFileSync(join(raiz, 'app/learn/[studentId]/conta/view.tsx'), 'utf-8')
    expect(tela).not.toContain('pode deixar em branco')
    expect(tela).not.toContain('you can leave it blank')
  })
})

describe('as três rotas que trocam senha derrubam as sessões antigas', () => {
  /**
   * A sessão do aluno é um token assinado e sem estado, bom por noventa
   * dias: sem subir a geração, trocar a senha não fecha porta nenhuma. Duas
   * das três rotas subiam. A que faltava era a do professor — e quando um
   * aluno me pede para resetar a senha dele, o motivo costuma ser que ele
   * perdeu o acesso, ou que alguém o tem.
   */
  for (const arquivo of [
    'app/api/student/password/route.ts',
    'app/api/student/recovery/reset/route.ts',
    'app/api/students/[id]/reset-password/route.ts',
  ]) {
    it(`${arquivo} sobe o sessionVersion`, () => {
      expect(readFileSync(join(raiz, arquivo), 'utf-8'))
        .toContain('sessionVersion: { increment: 1 }')
    })
  }
})

describe('reclamar uma conta é uma escrita, não um `if` e uma escrita', () => {
  /**
   * `findUnique` → conferir → `update` tem uma janela no meio: dois `claim`
   * simultâneos no mesmo link passavam os dois pelo `if`, e o segundo
   * sobrescrevia a senha do primeiro.
   */
  const rota = readFileSync(join(raiz, 'app/api/student/claim/route.ts'), 'utf-8')

  it('a condição vai no `where` da escrita, onde o banco a resolve', () => {
    expect(rota).toContain('updateMany({')
    expect(rota).toContain('where: { id: studentId, email: null, password: null }')
    expect(rota).toContain('reclamados.count === 0')
  })

  it('e um studentId que não é texto vira 400, e não 500 no Prisma', () => {
    expect(rota).toContain("typeof studentId !== 'string'")
  })
})

describe('o conteúdo pesado não pode entrar no bundle do navegador', () => {
  /**
   * Os barris (lib/trilhas/index.ts, lib/musicas/index.ts) têm `server-only`
   * e eram a porta da frente. Os arquivos de conteúdo eram a de serviço: um
   * `import` direto de dentro de um componente de cliente arrastaria tudo
   * para o navegador, e o sintoma seria só a página ficando pesada.
   */
  for (const arquivo of [
    'lib/trilhas/index.ts',
    'lib/musicas/index.ts',
    'lib/trilhas/viagem.ts',
    'lib/trilhas/morar-fora.ts',
    'lib/musicas/conteudo.ts',
  ]) {
    it(`${arquivo} é só de servidor`, () => {
      expect(readFileSync(join(raiz, arquivo), 'utf-8')).toContain("import 'server-only'")
    })
  }
})
