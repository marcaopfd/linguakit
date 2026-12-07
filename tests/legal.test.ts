import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { dataPorExtenso, identificacaoDoFornecedor, LEGAL } from '@/lib/legal'

const raiz = join(__dirname, '..')
const ler = (p: string) => readFileSync(join(raiz, p), 'utf8')

const PAGINAS = ['termos', 'privacidade', 'reembolso', 'contato'] as const

describe('as páginas legais', () => {
  it('existem todas as quatro', () => {
    for (const nome of PAGINAS) {
      expect(() => ler(`app/${nome}/page.tsx`), nome).not.toThrow()
    }
  })

  it('abrem sem login, ou não servem para nada', () => {
    // Elas existem justamente para quem ainda não tem conta ler antes de
    // criar uma. E plataforma de anúncio confere se abrem anônimas.
    const proxy = ler('proxy.ts')
    const publicas = proxy.slice(proxy.indexOf('const PUBLIC_EXACT'), proxy.indexOf('function isUnder'))
    for (const nome of PAGINAS) {
      expect(publicas, nome).toContain(`'/${nome}'`)
    }
  })

  it('estão no sitemap e liberadas no robots', () => {
    for (const nome of PAGINAS) {
      expect(ler('lib/sitemap.ts'), nome).toContain(`/${nome}`)
      expect(ler('app/robots.ts'), nome).toContain(`/${nome}`)
    }
  })

  it('são alcançáveis a partir da home e da página de vendas', () => {
    // Política que só existe se você digitar a URL não cumpre o papel.
    for (const pagina of ['app/page.tsx', 'app/ingles-para-morar-fora/page.tsx']) {
      expect(ler(pagina), pagina).toContain('RodapeLegal')
    }
  })

  it('têm título e descrição próprios', () => {
    for (const nome of PAGINAS) {
      const fonte = ler(`app/${nome}/page.tsx`)
      expect(fonte, nome).toContain('export const metadata')
      expect(fonte, nome).toContain('alternates: { canonical:')
    }
  })

  it('leem a identificação de um lugar só', () => {
    // Quatro textos com o nome do responsável escrito à mão viram quatro
    // textos que discordam entre si no dia em que um deles muda.
    for (const nome of PAGINAS) {
      const fonte = ler(`app/${nome}/page.tsx`)
      expect(fonte, nome).toContain("from '@/lib/legal'")
      expect(fonte, nome).not.toMatch(/Marcos\s+Dias/)
    }
  })

  it('não inventam um e-mail de contato', () => {
    // Enquanto LINGUAKIT_SUPORTE não existir, a tela diz que o canal está
    // sendo montado. Um mailto para endereço inexistente é pior que nada.
    const componente = ler('components/PaginaLegal.tsx')
    expect(componente).toContain('if (!LEGAL.email)')
    for (const nome of PAGINAS) {
      expect(ler(`app/${nome}/page.tsx`), nome).not.toMatch(/mailto:[a-z]/)
    }
  })

  it('não prometem o que o produto não faz', () => {
    // O reembolso caro é o que nasce de expectativa que ninguém desfez.
    const termos = ler('app/termos/page.tsx')
    expect(termos).toContain('Não tem certificado')
    expect(termos).toContain('Não tem aula ao vivo nem correção de pronúncia')
    expect(termos).toContain('Não promete prazo de fluência')
  })

  it('e também não NEGAM o que o produto faz', () => {
    /**
     * ESTE TESTE JÁ EXIGIU A FRASE CONTRÁRIA, e vale contar.
     *
     * Os Termos diziam "Não tem professor. Ninguém corrige a sua fala nem
     * responde dúvida individual" — e este teste segurava essa frase no
     * lugar. Metade dela era verdade e continua sendo: não há aula ao vivo
     * nem correção de pronúncia. A outra metade deixou de ser no dia em que
     * o canal de dúvidas entrou no produto, e é vendido: a landing promete
     * "a dúvida respondida à mão, por mim", e `/api/duvidas` existe, cobra
     * plano no POST e deixa o GET aberto.
     *
     * Contradição entre a página de vendas e os Termos é sempre perigosa, e
     * nesta direção é a pior das duas: os Termos são o documento que vale,
     * então o site vendia uma coisa e se comprometia com outra, por escrito.
     */
    const termos = ler('app/termos/page.tsx')
    expect(termos).not.toMatch(/responde dúvida individual/)
    expect(termos).toMatch(/dúvida/i)

    // E a promessa que sobrou nos Termos é a que o código cumpre.
    const rota = ler('app/api/duvidas/route.ts')
    expect(rota).toContain('podeAbrir')
    expect(rota).toContain('faz parte do plano completo')
  })

  it('não dizem que o link do curso abre a conta de quem tem senha', () => {
    /**
     * Diziam: "quem tem o link /learn/<id> consegue abrir o seu curso",
     * sem ressalva. `podeAgirComo` termina em `return !temSenha` — o link
     * sozinho só serve para quem AINDA NÃO criou senha, que é a credencial
     * de quem chegou pelo teste de nível.
     *
     * Dito sem a ressalva, o texto assustava à toa quem tinha feito tudo
     * certo, e passava a ideia de que criar senha não adianta.
     */
    expect(ler('lib/student-auth.ts')).toContain('return !temSenha')
    const termos = ler('app/termos/page.tsx')
    expect(termos).toMatch(/Antes de você criar uma senha/)
    expect(termos).toMatch(/o link sozinho deixa de servir/)
  })

  it('dizem os sete dias do Código de Defesa do Consumidor', () => {
    const reembolso = ler('app/reembolso/page.tsx')
    expect(reembolso).toMatch(/7 dias|sete dias/i)
    expect(reembolso).toContain('artigo 49')
  })
})

describe('o que a política de privacidade afirma', () => {
  const politica = ler('app/privacidade/page.tsx')

  it('o que a política diz sobre rastreamento bate com o que o código faz', () => {
    // A versão anterior deste teste exigia a frase "Não há nenhum rastreador
    // no site", que era verdade até 29/11/2026. Ele fez o trabalho dele: no
    // dia em que o pixel do Meta entrou, quebrou.
    //
    // Mas cravar a resposta de hoje é o mesmo erro ao contrário — agora
    // "tem pixel" ficaria cravado, e no dia em que alguém tirasse o pixel a
    // política passaria a assustar à toa. Então a regra passa a ser a de
    // verdade: o texto e o código precisam CONCORDAR, nos dois sentidos.
    const fontes = varrer(join(raiz, 'app')).concat(varrer(join(raiz, 'components')))
    const comRastreador = fontes.filter(arquivo => {
      const src = readFileSync(arquivo, 'utf8')
      return ['googletagmanager', 'gtag(', 'fbq(', 'hotjar', 'connect.facebook.net']
        .some(marca => src.includes(marca))
    })

    if (comRastreador.length === 0) {
      expect(politica, 'sem rastreador no código, a política deve dizer isso').toContain('Não há nenhum rastreador no site')
      return
    }

    // Há rastreador. Então a política não pode negá-lo, precisa nomeá-lo,
    // precisa dizer que ele depende do "sim" e precisa ensinar a dizer não —
    // consentimento que não se pode revogar não é consentimento (LGPD, 8º §5º).
    expect(politica, `rastreador em ${comRastreador.join(', ')}`).not.toContain('Não há nenhum rastreador no site')
    expect(politica).toContain('pixel do Facebook')
    expect(politica).toContain('só carrega se você aceitar')
    expect(politica).toMatch(/Para mudar de ideia/)

    // E o que carrega tem de estar atrás do consentimento de verdade.
    const pixel = ler('components/PixelDoMeta.tsx')
    expect(pixel).toMatch(/podeRastrear\(estado\)\s*&&/)

    // Nenhum pacote de analytics entrou de carona: o consentimento foi pedido
    // para UM rastreador, e é só esse que pode existir.
    const pacote = JSON.parse(ler('package.json'))
    const deps = { ...pacote.dependencies, ...pacote.devDependencies }
    for (const proibida of ['@vercel/analytics', '@vercel/speed-insights', 'posthog-js', 'react-ga', 'mixpanel-browser']) {
      expect(deps[proibida], proibida).toBeUndefined()
    }
  })

  it('só diz que a gravação não sai do aparelho enquanto for verdade', () => {
    expect(politica).toContain('não sai do seu')
    const gravador = ler('components/RecordButton.tsx')
    // Nada de envio: sem fetch e sem FormData no componente que grava.
    expect(gravador).not.toMatch(/\bfetch\s*\(/)
    expect(gravador).not.toContain('FormData')
  })

  it('lista os cookies que existem de verdade', () => {
    for (const cookie of ['lk_student', 'lk_session', 'lk_trilha']) {
      expect(politica, cookie).toContain(cookie)
    }
  })

  it('nomeia quem processa os dados', () => {
    for (const terceiro of ['Vercel', 'Neon', 'YouTube', 'Resend']) {
      expect(politica, terceiro).toContain(terceiro)
    }

    /**
     * A Resend faltava, e não por descuido de escrita: ela entrou no produto
     * depois da política. Ela recebe o E-MAIL do aluno e o texto da mensagem
     * toda vez que o webhook de pagamento avisa "seu acesso está pronto" —
     * é operadora de dado pessoal, e a lista de "com quem a gente divide"
     * existe exatamente para nomear quem é.
     *
     * A regra geral: quem recebe dado de aluno tem que estar na lista. Este
     * teste pega o caso que já aconteceu; o próximo serviço novo vai
     * depender de alguém lembrar, e é por isso que ele está escrito aqui.
     */
    expect(ler('lib/email.ts')).toContain('api.resend.com')
    // O processador de pagamento vem do lib/legal, para a política e os
    // termos nunca citarem plataformas diferentes.
    expect(politica).toContain('LEGAL.pagamento.nome')
    expect(LEGAL.pagamento.nome).toBeTruthy()
  })
})

describe('as exigências da LGPD que estavam faltando', () => {
  const politica = ler('app/privacidade/page.tsx')

  it('diz que os dados atravessam a fronteira, e quais ficam', () => {
    /**
     * LGPD art. 33: transferência internacional precisa de base legal e de
     * transparência. A política não dizia uma palavra sobre isso, e metade
     * da infraestrutura é americana.
     *
     * A parte boa, que a política passou a dizer porque é verdade e foi
     * conferida na string de conexão: o banco está em `sa-east-1`, São
     * Paulo. A conta, o progresso e as respostas do aluno não saem do país.
     */
    expect(politica).toContain('transferência internacional')
    expect(politica).toContain('art. 33')
    expect(politica).toMatch(/São Paulo/)
  })

  it('nomeia o encarregado, que é o canal do art. 41', () => {
    expect(politica).toMatch(/encarregado pelo tratamento de dados pessoais/)
    expect(politica).toContain('art. 41')
    expect(politica).toContain('ANPD')
  })

  it('usa a idade que a lei usa, que é 12 e não 13', () => {
    // Art. 14 da LGPD, seguindo o ECA: criança é quem tem menos de 12.
    // Treze é o número da COPPA americana, que não vale aqui — e foi de lá
    // que ele veio, como vem na metade dos sites brasileiros.
    expect(politica).toMatch(/menos de 12 anos/)
    expect(politica).not.toMatch(/menores de 13 anos/)
  })

  it('revogar o cookie é um botão, e não uma instrução', () => {
    /**
     * Art. 8º, §5º: o consentimento pode ser revogado por procedimento
     * gratuito e FACILITADO. A política mandava a pessoa apagar os dados do
     * site nas configurações do navegador — o que, de quebra, derruba o
     * login dela. Dar o "sim" custava um clique; tirar custava um passeio
     * pelas configurações e a conta junto.
     */
    expect(politica).toContain('<BotaoDeCookies />')
    expect(politica).not.toMatch(/apague os dados deste site no/)

    const botao = ler('components/BotaoDeCookies.tsx')
    expect(botao).toContain('localStorage.removeItem(CHAVE_DO_CONSENTIMENTO)')
    expect(botao).toContain('new Event(EVENTO_DE_REVISAO)')

    // E o banner escuta: sem isto o botão apaga e nada acontece na tela.
    expect(ler('components/PixelDoMeta.tsx')).toContain('addEventListener(EVENTO_DE_REVISAO')
  })

  it('a newsletter se desmarca de verdade, como a política promete', () => {
    /**
     * A política dizia "o consentimento da newsletter você desmarca quando
     * quiser". A caixinha existia só no cadastro; depois dele não havia tela
     * nem rota. A promessa estava escrita na página que serve de prova de
     * que a obrigação era conhecida.
     */
    expect(politica).toMatch(/newsletter você desmarca quando quiser/)

    const rota = ler('app/api/student/newsletter/route.ts')
    expect(rota).toContain('podeAgirComo')
    // Desmarcar apaga a data: um `newsletterAt` de consentimento revogado
    // não prova nada.
    expect(rota).toContain('newsletterAt: newsletter ? new Date() : null')

    const tela = ler('app/learn/[studentId]/conta/view.tsx')
    expect(tela).toContain("fetch('/api/student/newsletter'")
    expect(tela).toContain('<Newsletter studentId={studentId}')
  })

  it('a identificação do fornecedor existe, e sai do ambiente', () => {
    /**
     * Decreto 7.962/2013, art. 2º, I e II: nome, CPF/CNPJ e endereço em
     * local de destaque. Vêm do ambiente porque são dados pessoais do
     * responsável e este repositório é lido por mais gente que o site.
     *
     * Enquanto as variáveis não existirem, a linha vem curta — e isso é uma
     * PENDÊNCIA, não um estado final. Este teste guarda o mecanismo; quem
     * preenche o valor é o Marcos.
     */
    const legal = ler('lib/legal.ts')
    expect(legal).toContain('process.env.LINGUAKIT_DOCUMENTO')
    expect(legal).toContain('process.env.LINGUAKIT_ENDERECO')
    expect(ler('components/PaginaLegal.tsx')).toContain('<IdentificacaoDoFornecedor />')
  })

  it('e nunca mostra um documento inventado', () => {
    // Sem a variável, a linha some. CNPJ de mentira numa página legal é
    // outro problema, e bem maior do que a ausência.
    delete process.env.LINGUAKIT_DOCUMENTO
    const linhas = identificacaoDoFornecedor()
    expect(linhas.some(l => l.rotulo === 'CPF/CNPJ')).toBe(false)
    expect(linhas[0]).toEqual({ rotulo: 'Responsável', valor: LEGAL.responsavel })
  })
})

describe('a identificação do site', () => {
  it('tem data de atualização legível', () => {
    expect(LEGAL.atualizadoEm).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(dataPorExtenso('2026-11-25')).toBe('25 de novembro de 2026')
  })

  it('a localidade aponta o domicílio brasileiro do fornecedor', () => {
    /**
     * Enquanto LINGUAKIT_ENDERECO não existe, esta linha é a ÚNICA coisa que
     * a página legal diz sobre onde está o fornecedor. Ela tem de apontar o
     * domicílio — Brasil —, e não a cidade onde o responsável mora.
     *
     * Este teste existe porque o valor já esteve errado no ar: dizia
     * 'Dublin, Irlanda', e nada quebrava. É o tipo de dado que apodrece sem
     * fazer barulho, que é justamente o que precisa de teste.
     */
    expect(LEGAL.localidade).toContain('Brasil')
    expect(LEGAL.localidade).not.toMatch(/Irlanda|Dublin/)
  })

  it('não traz e-mail pessoal cravado no código', () => {
    expect(ler('lib/legal.ts')).not.toMatch(/@gmail|@hotmail|@outlook/)
  })
})

/** Todos os .tsx e .ts de uma pasta, recursivamente. */
function varrer(dir: string): string[] {
  const saida: string[] = []
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const caminho = join(dir, item.name)
    if (item.isDirectory()) saida.push(...varrer(caminho))
    else if (/\.tsx?$/.test(item.name)) saida.push(caminho)
  }
  return saida
}
