import { jsonLdSeguro } from '@/lib/json-ld'
import type { CSSProperties } from 'react'
import Link from 'next/link'
import { RodapeLegal } from '@/components/PaginaLegal'
import { Caramelo } from '@/components/Caramelo'
import { Rabisco } from '@/components/Rabisco'
import { CourseCardEn } from '@/components/CoursePicker'
import { Icon } from '@/components/Icon'
import { ProductPreview } from '@/components/ProductPreview'
import { numerosDoCursoGeral, numerosDoProduto } from '@/lib/numeros'
import { PRECOS, descontoDoAnual, emReais, mensalidadeDoAnual } from '@/lib/precos'
import { SITE_URL } from '@/lib/site'
import { TRILHAS } from '@/lib/trilhas'
import { TOTAL_DE_QUESTOES } from '@/lib/placement-test'
import { EstilosDaHome } from './estilos-home'

/**
 * A porta de entrada.
 *
 * Ela encaminha E vende, nessa ordem. Quem chega está decidindo qual curso é
 * o dele, e a página existe para responder isso rápido — mas também para
 * dizer as duas coisas que ninguém descobria rolando: que o curso do A1 ao
 * C2 é de graça, e que existe um plano para quem vai sair do país.
 *
 * ─── O que mudou, e por quê ─────────────────────────────────────────────
 *
 * 1. OS NÚMEROS ERAM FALSOS. A página anunciava "+1.700 exercícios" e o
 *    curso tem 882. Os 1.700 só fechavam somando vocabulário, falas de
 *    diálogo e erros comuns — que são conteúdo, mas não são exercício. Agora
 *    tudo vem de numerosDoCursoGeral(), contado do currículo, e um teste
 *    proíbe número cravado aqui. Exagerar não ganha aluno: custa o direito
 *    de ser levado a sério no resto da página, onde tudo é verdade.
 *
 * 2. AS TRILHAS NÃO EXISTIAM AQUI. O maior diferencial do produto — ser
 *    organizado pelo motivo de quem estuda — não era nem citado na porta de
 *    entrada. Agora elas são o bloco central, lidas de TRILHAS, com o número
 *    real de módulos de cada uma.
 *
 * 3. O PLANO ERA INVISÍVEL. Primeiro não havia uma linha sobre o que é pago;
 *    depois passou a haver duas — dois parágrafos, sem botão nenhum. A página
 *    explicava que existia um plano e não dava como assinar. Agora a oferta é
 *    um bloco de dois cartões de mesmo peso, com preço lido de lib/precos.ts
 *    e com destino: "Assinar agora" sai da home.
 *
 *    O destino é /cadastro?next=assinar, e não o checkout. Não é fricção
 *    gratuita: o aviso de compra da Kiwify acha o aluno pelo e-mail da conta,
 *    e só por ele. Mandar alguém sem conta direto para o pagamento é dinheiro
 *    entrando sem liberar nada — está explicado em lib/kiwify.ts.
 *
 * 5. O GRÁTIS E O PAGO ESTAVAM LONGE DEMAIS. "Grátis" era um olho de onze
 *    pixels no topo, e o plano vivia sete seções abaixo. As duas perguntas
 *    que todo visitante faz — quanto custa, e para que serve — agora são
 *    respondidas no primeiro quadro, com os dois botões ali.
 *
 * 4. A FORMA. Tipo pequeno, tudo com a mesma largura e sem movimento nenhum.
 *    Agora segue o mesmo sistema da página de vendas: curvas fortes, tracking
 *    por tamanho, movimento vindo do papel do elemento e estado de toque em
 *    tudo que se aperta.
 *
 * 6. A ASSINATURA NÃO APARECIA, E A PÁGINA NÃO SE MOVIA. Duas coisas que são
 *    a mesma coisa. Quem abria a janela não via nada sobre o plano, porque o
 *    único lugar que falava dele era um bloco de preço no fim; e o que a
 *    assinatura ENTREGA — dezoito módulos escritos à mão, um por situação —
 *    não estava em lugar nenhum. Entraram, nesta ordem:
 *
 *    • a barra que materializa quando o herói sai, com "Assinar" e o preço,
 *      para que a ação exista em toda tela depois da primeira;
 *    • uma seção do tamanho de um herói, escura, com o TRILHO dos módulos:
 *      no desktop ela prende a página e o trilho anda com a rolagem, no
 *      celular é rolagem de dedo com encaixe. Dezoito cartões numa grade
 *      seriam uma parede que ninguém lê; em trilho, a pessoa percorre — e o
 *      percurso é o próprio argumento do plano;
 *    • o preço subiu para logo depois dele, porque "o que eu levo" e "quanto
 *      custa" se respondem juntos;
 *    • o título sai de dentro de uma fenda, linha por linha, e a frase que
 *      carrega a oferta acende palavra por palavra conforme a página rola.
 *
 *    Nada disso esconde conteúdo de quem não anima: toda revelação vive
 *    dentro de "prefers-reduced-motion: no-preference" e de "@supports
 *    (animation-timeline: view())". Sem suporte, a página chega inteira e
 *    parada — não em branco.
 *
 * O que continua igual de propósito: nenhum depoimento e nenhuma contagem de
 * alunos. Inventar qualquer um dos dois é a coisa mais barata que existe
 * numa página dessas, e o jeito mais rápido de não merecer a confiança de
 * ninguém. O que faz as vezes de prova é ser específico sobre o que tem
 * dentro.
 */

// 'en': esta página é em português e vende o curso de INGLÊS. Ver o
// comentário em numerosDoCursoGeral — ela anunciava os números do outro.
const geral = numerosDoCursoGeral('en')

/**
 * O título, quebrado à mão em três linhas curtas.
 *
 * Cada linha é uma fenda própria, e sai de dentro dela. Uma linha longa
 * quebraria sozinha no celular e as duas metades subiriam juntas, o que
 * desmancha o efeito — então as linhas são curtas o bastante para caberem
 * inteiras na menor largura que a página atende.
 */
const TITULO_LINHAS = ['Aprenda inglês', 'sozinho, do zero', 'ao avançado.']

const TITULO = 'LinguaKit — aprenda inglês sozinho, de graça, do zero ao avançado'
const DESCRICAO =
  `Teste de nível em 10 minutos, ${geral.unidades} unidades do A1 ao C2 e ${geral.exercicios} `
  + 'exercícios falados — no sotaque do lugar para onde você vai. Gratuito.'

/**
 * O que a home diz de si para a busca e para quem compartilha o link.
 *
 * FALTAVAM AS TRÊS COISAS que a página de vendas já tinha: canonical,
 * OpenGraph e dados estruturados. O efeito de cada falta:
 *
 *   Sem canonical, a mesma home responde em `/`, com `?utm_source=...`
 *   colado pelo anúncio e no domínio `www`. São três endereços com o mesmo
 *   conteúdo, e o Google escolhe um sozinho — às vezes o que tem a UTM.
 *
 *   Sem OpenGraph, o link colado no WhatsApp e no Instagram vira uma linha
 *   de texto cinza. A página de vendas aparece bonita e a home não, e a
 *   home é o que as pessoas compartilham.
 *
 *   Sem JSON-LD, o Google não sabe que isto é um CURSO, e não um site
 *   qualquer. O `Course` é o que dá chance de aparecer como curso na busca.
 *
 * O título também mudou: dizia "inglês ou português", e quem digita no
 * Google é brasileiro procurando inglês. O curso de português continua
 * existindo e tem a porta dele, mas não disputa o título.
 */
export const metadata = {
  title: TITULO,
  description: DESCRICAO,
  alternates: { canonical: '/' },
  openGraph: {
    title: TITULO,
    description: DESCRICAO,
    type: 'website',
    locale: 'pt_BR',
    url: '/',
  },
  twitter: { card: 'summary_large_image', title: TITULO, description: DESCRICAO },
}

const PERGUNTAS = [
  { q: 'Quanto custa?', a: `Nada para começar, e nada para continuar: o curso do A1 ao C2 é de graça — as ${geral.unidades} unidades, os exercícios, o áudio e a revisão. O plano, a partir de ${emReais(PRECOS.monthly.centavos)} por mês, é para quem vai sair do país: as trilhas de viagem e de mudança inteiras, as conversas e o kit de bolso.` },
  { q: 'Preciso de professor?', a: 'Não. Ele foi feito para ser feito sozinho, do teste até o C2. E quando travar, você manda a dúvida de dentro do curso e eu respondo na mão.' },
  { q: 'Quanto tempo por dia?', a: 'Uma rodada tem cerca de doze perguntas e dá para fazer na fila do mercado. Quantas rodadas por dia é com você.' },
  { q: 'Funciona no celular?', a: 'Foi desenhado para o celular primeiro. Dá para salvar na tela de início do iPhone ou do Android e usar como se fosse um aplicativo.' },
  { q: 'E se eu já souber alguma coisa?', a: 'Melhor ainda. O teste de dez minutos mostra o que você já domina e o que falta, e te coloca na unidade certa em vez de no começo.' },
  { q: 'Como eu sei que estou melhorando?', a: 'O portal mostra cada unidade concluída, sua porcentagem de acerto e a lista do que você errou — com a resposta certa ao lado.' },
]

export default function HomePage() {
  const n = numerosDoProduto()
  const trilhas = TRILHAS.filter(t => t.disponivel)
  // As trilhas que o plano abre: as escritas, sem o Inglês Geral, que é o
  // curso grátis. O mesmo filtro de numerosDoProduto(), para o cartão do
  // plano nunca listar uma trilha que os números não contaram.
  const pagas = TRILHAS.filter(t => t.disponivel && t.id !== 'geral' && t.modulos.length > 0)
  // Os módulos do trilho, na ordem das trilhas e carregando o nome da trilha
  // de onde vieram. Sai dos dados: se uma trilha crescer, o trilho cresce
  // junto — inclusive o comprimento do percurso, que o CSS calcula de --n.
  const modulosPagos = pagas.flatMap(t => t.modulos.map(m => ({ ...m, trilha: t.nome })))

  /*
   * O QUE ESTA PÁGINA É, para uma máquina ler.
   *
   * O comentário do `metadata` acima já explicava a falta; aqui ela é
   * preenchida. Três coisas, e nenhuma a mais:
   *
   *   `WebSite` — diz que o domínio é um site com nome, e é o que amarra as
   *   outras páginas a uma marca só em vez de a seis endereços soltos.
   *
   *   `Course` — o curso GRÁTIS, que é o que esta porta oferece. O preço
   *   zero está escrito, e isso é de propósito: sem `offers` o Google não
   *   sabe se é grátis, e "grátis" é o argumento principal da página. O
   *   plano pago tem a página de vendas, e é lá que ele é declarado.
   *
   *   `FAQPage` — as mesmas seis perguntas que a página mostra, lidas de
   *   PERGUNTAS. Copiar o texto aqui seria criar uma segunda versão que
   *   envelhece sozinha, e dado estruturado que não bate com o que está na
   *   tela é motivo de penalidade, não de resultado rico.
   *
   * Os números vêm de `numerosDoCursoGeral()` pelo mesmo motivo de sempre:
   * o que a busca mostra e o que a página diz têm de ser o mesmo número.
   */
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: 'LinguaKit',
        url: `${SITE_URL}/`,
        inLanguage: 'pt-BR',
        publisher: { '@type': 'Organization', name: 'LinguaKit', url: `${SITE_URL}/` },
      },
      {
        '@type': 'Course',
        name: 'Inglês do zero ao avançado, para estudar sozinho',
        description: DESCRICAO,
        url: `${SITE_URL}/`,
        inLanguage: 'pt-BR',
        teaches: 'Inglês do A1 ao C2: vocabulário, gramática, escuta e pronúncia',
        educationalLevel: 'A1–C2 (CEFR)',
        isAccessibleForFree: true,
        provider: { '@type': 'Organization', name: 'LinguaKit', url: `${SITE_URL}/` },
        hasCourseInstance: {
          '@type': 'CourseInstance',
          courseMode: 'online',
          courseWorkload: 'PT15M',
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'BRL',
          category: 'Free',
          availability: 'https://schema.org/InStock',
          url: `${SITE_URL}/test`,
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: PERGUNTAS.map(p => ({
          '@type': 'Question',
          name: p.q,
          acceptedAnswer: { '@type': 'Answer', text: p.a },
        })),
      },
    ],
  }

  return (
    <div className="hm" style={{ background: 'var(--cream)', minHeight: '100dvh' }}>
      <EstilosDaHome />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdSeguro(jsonLd) }}
      />

      {/* ───────────── A barra do topo ─────────────
          Ela está aqui desde o primeiro pixel, mas chega em duas partes.

          ENTRAR não espera rolagem. Quem já é aluno não chega nesta página
          para ser convencido: chega para entrar. Antes disto a única porta
          estava no rodapé, depois de uma página inteira de argumento de
          venda — o aluno tinha de rolar o discurso até o fim para fazer a
          única coisa que queria. Erro de ordem, não de estilo.

          ASSINAR e o vidro da barra continuam chegando com a rolagem, pelo
          motivo de sempre: enquanto o herói está na tela, o botão dele está
          na tela, e uma segunda cópia aqui em cima seria repetição. O Entrar
          não é cópia de nada, e é por isso que ele pode vir desde o começo.

          Vai para /entrar (aluno: e-mail e senha), não para /login, que é a
          senha única do professor e está em inglês. */}
      <header className="hm-topo">
        <Link href="/" className="hm-topo-marca">LinguaKit</Link>
        <div className="hm-topo-grupo">
          <Link href="#plano" className="hm-topo-link hm-topo-tarde">O que o plano abre</Link>
          <Link href="/entrar" className="hm-topo-entrar">Entrar</Link>
          <Link href="/cadastro?next=assinar&course=en" className="hm-cta-pequeno hm-topo-tarde">
            Assinar · {emReais(PRECOS.monthly.centavos)}/mês
          </Link>
        </div>
        <div className="hm-progresso" aria-hidden />
      </header>

      {/* ───────────── 1. O que é isto ─────────────
          `overflow: clip`, nunca `hidden`. As duas cortam o rabisco que
          escapa, mas `hidden` transforma a seção num CONTÊINER DE ROLAGEM — e
          aí a linha de tempo do herói mede a rolagem DESTA seção, que nunca
          rola, e a barra do topo não aparece nunca. */}
      <section
        className="hm-secao hm-primeira hm-grao"
        style={{ background: 'var(--panel)', color: 'var(--on-panel)', position: 'relative', overflow: 'clip', paddingBottom: 'clamp(2rem, 5vw, 3rem)' }}
      >
        <div className="hm-centro hm-heroi hm-entra" style={{ textAlign: 'center', position: 'relative' }}>
          <div aria-hidden style={{ position: 'absolute', top: -64, left: '50%', transform: 'translateX(-50%)', opacity: .5 }}>
            <Rabisco largura={260} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', position: 'relative' }}>
            <Caramelo mood="happy" size={88} />
          </div>

          <div
            className="hm-olho"
            style={{ color: 'var(--accent)', marginTop: '1.1rem', ['--atraso' as string]: '60ms' }}
          >
            Grátis, sem prazo e sem cartão
          </div>

          <h1 className="hm-display" style={{ marginTop: '.9rem', ['--atraso' as string]: '60ms' }}>
            {TITULO_LINHAS.map((linha, i) => (
              <span
                key={linha}
                className="hm-fenda"
                style={{ ['--atraso' as string]: `${80 + i * 90}ms` } as CSSProperties}
              >
                {/* O espaço depois de cada linha não aparece (a fenda é um
                    bloco), mas mantém a frase inteira quando alguém copia o
                    título ou quando um leitor de tela lê de uma vez. */}
                <span>{i < TITULO_LINHAS.length - 1 ? `${linha} ` : linha}</span>
              </span>
            ))}
          </h1>

          <p
            className="hm-lead"
            style={{ color: 'color-mix(in srgb, var(--on-panel) 72%, transparent)', maxWidth: '36rem', margin: '1.2rem auto 0', ['--atraso' as string]: '170ms' }}
          >
            Um teste de dez minutos diz exatamente onde você começa. Depois são{' '}
            {geral.unidades} unidades no seu ritmo, com tudo falado em voz alta
            — no sotaque do lugar para onde você vai.
          </p>

          {/* As duas metades da oferta, ditas de uma vez.
              Elas estavam na página, mas separadas por sete seções de rolagem:
              quem entrava não descobria que o curso é grátis sem ler até o
              fim, e não descobria que existe um plano de jeito nenhum. São as
              duas perguntas que todo visitante faz — quanto custa, e para que
              serve — e agora as duas são respondidas antes do primeiro
              rolar. */}
          <p
            className="hm-lead"
            style={{ maxWidth: '36rem', margin: '1.1rem auto 0', ['--atraso' as string]: '230ms' }}
          >
            <strong style={{ fontWeight: 700 }}>
              O curso do A1 ao C2 é de graça, para sempre.
            </strong>{' '}
            <span style={{ color: 'color-mix(in srgb, var(--on-panel) 72%, transparent)' }}>
              O plano é para quem vai sair do país: viajar, morar, trabalhar e
              passar numa entrevista lá fora.
            </span>
          </p>

          <div className="hm-botoes" style={{ marginTop: '1.7rem', ['--atraso' as string]: '290ms' }}>
            <Link href="/test?lang=en" className="hm-cta">
              Começar de graça →
            </Link>
            <Link href="#plano" className="hm-cta hm-cta-fantasma">
              Ver o plano
            </Link>
          </div>

          <p
            style={{ fontSize: 13.5, color: 'color-mix(in srgb, var(--on-panel) 55%, transparent)', marginTop: '1.2rem', ['--atraso' as string]: '340ms' }}
          >
            Sem cartão para começar. Também ensinamos português para quem fala inglês.
          </p>
        </div>
      </section>

      {/* ───────────── 2. A porta ─────────────
          ERA "qual porta é a sua", com os dois cursos lado a lado.

          Esta página é escrita em português, chama-se "Aprenda inglês
          sozinho" e vende o curso de inglês de cima a baixo. Dar metade desta
          seção ao curso de português era fazer todo visitante responder uma
          pergunta que ele já tinha respondido ao entender o título — e, pior,
          oferecer a ele um desvio no exato ponto em que ele ia começar.

          Quem fala inglês e caiu aqui por engano não ficou sem caminho: tem a
          linha discreta logo abaixo, o link do rodapé, e /test, que continua
          sendo a página das duas portas, porque escolher é o que ELA faz. */}
      <section className="hm-secao" style={{ paddingTop: 'clamp(1.5rem, 4vw, 2.25rem)' }}>
        <div className="hm-estreito">
          <CourseCardEn />
          <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--ink3)', marginTop: '1rem' }} lang="en">
            <Link href="/test?lang=pt" className="hm-link" style={{ color: 'var(--ink3)' }}>
              Looking to learn Brazilian Portuguese instead?
            </Link>
          </p>
        </div>
      </section>

      {/* ───────────── 3. As trilhas ─────────────
          O diferencial do produto é ser organizado pelo MOTIVO de quem
          estuda, e isso não aparecia na porta de entrada. Os números de
          módulos vêm do registro das trilhas. */}
      <section className="hm-secao" style={{ background: 'var(--paper)' }}>
        <div className="hm-centro">
          <div className="hm-lidera" style={{ maxWidth: '34rem' }}>
            <div className="hm-olho" style={{ color: 'var(--ink3)' }}>Por onde começar</div>
            <h2 className="hm-titulo" style={{ marginTop: '.9rem' }}>
              O curso é organizado pelo seu motivo.
            </h2>
            <p className="hm-lead" style={{ color: 'var(--ink2)', marginTop: '.8rem' }}>
              Ninguém aprende inglês &ldquo;em geral&rdquo;. Aprende porque vai
              viajar, porque vai se mudar, ou porque quer subir de nível. Cada
              um desses motivos tem a sua trilha.
            </p>
          </div>

          <div className="hm-trilhas" style={{ marginTop: 'clamp(1.75rem, 4vw, 2.5rem)' }}>
            {trilhas.map(t => (
              <Link
                key={t.id}
                href={t.id === 'geral' ? '/test?lang=en' : '/ingles-para-morar-fora'}
                className="hm-trilha hm-apoia"
              >
                <span style={{ fontSize: 30 }} aria-hidden>{t.emoji}</span>
                <h3 className="hm-sub" style={{ marginTop: '.85rem' }}>{t.nome}</h3>
                <p style={{ fontSize: '.92rem', lineHeight: 1.6, color: 'var(--ink2)', marginTop: '.4rem' }}>
                  {t.promessa}
                </p>
                <div className="hm-trilha-pe hm-olho" style={{ color: 'var(--ink3)' }}>
                  {t.id === 'geral'
                    ? `${geral.niveis} níveis · ${geral.unidades} unidades`
                    : `${t.modulos.length} módulos`}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      {/* ───────────── 4. A assinatura, e o que ela abre ─────────────
          A página não dizia uma palavra sobre o plano antes do fim, e o que
          ele ENTREGA não aparecia em lugar nenhum. Esta seção é do tamanho de
          um herói de propósito: é a coisa que precisa ser vendida.

          Os módulos vêm dos dados, não de uma lista escrita aqui. Em grade
          vertical seriam uma parede que ninguém lê; em trilho, a pessoa
          percorre — e o percurso é o próprio argumento, que o produto é
          organizado por situação. No desktop a seção prende e o trilho anda
          com a rolagem; no celular é rolagem de dedo com encaixe. */}
      <section
        id="assinatura"
        className="hm-trilho-wrap hm-grao"
        style={{ ['--n' as string]: modulosPagos.length, background: 'var(--panel)', color: 'var(--on-panel)' } as CSSProperties}
      >
        <div className="hm-trilho-sticky">
          <div style={{ width: '100%' }}>
            <div className="hm-secao" style={{ paddingBottom: 0, paddingTop: 'clamp(2.5rem, 6vw, 4rem)' }}>
              <div className="hm-centro">
                <div style={{ maxWidth: '40rem' }}>
                  <div className="hm-olho hm-apoia" style={{ color: 'var(--accent)' }}>A assinatura</div>
                  <h2 className="hm-display hm-lidera" style={{ fontSize: 'clamp(1.75rem, 5.4vw, 2.9rem)', marginTop: '.9rem' }}>
                    O plano é o inglês que a vida lá fora cobra.
                  </h2>
                  <p className="hm-lead" style={{ color: 'color-mix(in srgb, var(--on-panel) 72%, transparent)', marginTop: '1rem' }}>
                    <Acende
                      texto={`Ninguém aprende inglês primeiro e descobre depois como alugar um quarto, abrir conta num banco, explicar uma dor no pronto-socorro ou responder numa entrevista. Aqui as duas coisas vêm juntas: ${n.modulos} módulos escritos à mão, um por situação, e cada um termina numa frase que começa com "Você consegue".`}
                      de={4}
                      ate={44}
                    />
                  </p>
                </div>
              </div>
            </div>

            <div className="hm-trilho" style={{ marginTop: 'clamp(1.5rem, 4vw, 2.25rem)' }}>
              {modulosPagos.map(m => (
                <article key={m.id} className="hm-modulo">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem' }}>
                    <span style={{ fontSize: 22 }} aria-hidden>{m.emoji}</span>
                    <span className="hm-olho" style={{ color: 'var(--ink3)', fontSize: 10 }}>{m.trilha}</span>
                  </div>
                  <h3 className="hm-sub" style={{ marginTop: '.85rem' }}>{m.nome}</h3>
                  <p style={{ fontSize: '.9rem', lineHeight: 1.6, color: 'var(--ink2)', marginTop: '.45rem' }}>
                    {m.consegue}
                  </p>
                </article>
              ))}
            </div>

            <div className="hm-trilho-regua" aria-hidden />
          </div>
        </div>
      </section>

      {/* ───────────── 5. A oferta ─────────────
          Vem logo depois do trilho porque "o que eu levo" e "quanto custa"
          são a mesma pergunta, feita duas vezes.

          Não são mais dois cartões iguais lado a lado — esse desenho é o que
          toda página gerada tem, e ele achata a diferença justamente onde ela
          importa. O grátis é uma coluna com uma régua em cima: ele se vende
          sozinho dizendo R$ 0. O pago tem corpo, cor e anel, porque é o que
          precisa ser vendido. */}
      <section id="plano" className="hm-secao">
        <div className="hm-centro">
          <div className="hm-lidera" style={{ maxWidth: '38rem' }}>
            <div className="hm-olho" style={{ color: 'var(--ink3)' }}>Grátis de verdade</div>
            <h2 className="hm-titulo" style={{ marginTop: '.9rem' }}>
              O curso inteiro é de graça.<br />O plano é para quem vai sair do país.
            </h2>
            <p className="hm-lead" style={{ color: 'var(--ink2)', marginTop: '.8rem' }}>
              Não é teste de sete dias que vira cobrança. O que é de graça
              continua de graça, sem cartão e sem prazo.
            </p>
          </div>

          {/* A entrada é do contêiner, e não de cada cartão: o destacado tem
              um deslocamento próprio, e uma animação que termina em
              "transform: none" apagaria esse deslocamento. */}
          <div className="hm-planos hm-apoia" style={{ marginTop: 'clamp(2rem, 5vw, 3rem)' }}>
            <div className="hm-plano">
              <div className="hm-olho" style={{ color: 'var(--ink3)' }}>Sempre grátis</div>
              <div className="hm-preco">R$ 0</div>
              <div style={{ fontSize: 13, color: 'var(--ink3)', marginTop: '.4rem' }}>
                sem prazo e sem cartão
              </div>
              <ul className="hm-lista" style={{ color: 'var(--ink2)' }}>
                <li>As {geral.unidades} unidades do A1 ao C2, com áudio em tudo</li>
                <li>O teste de nível e a unidade exata por onde começar</li>
                <li>A revisão dos seus erros e a palavra do dia</li>
                <li>O primeiro módulo de cada trilha e a primeira música de cada tipo</li>
              </ul>
              <div className="hm-plano-pe">
                <Link href="/test?lang=en" className="hm-cta hm-cta-claro" style={{ width: '100%' }}>
                  Começar de graça →
                </Link>
              </div>
            </div>

            <div className="hm-plano hm-plano--destaque">
              <div className="hm-selo">Para sair do país</div>
              <div className="hm-olho" style={{ color: 'color-mix(in srgb, var(--on-panel) 60%, transparent)' }}>O plano</div>
              <div className="hm-preco">{emReais(PRECOS.monthly.centavos)}</div>
              <div style={{ fontSize: 13, color: 'color-mix(in srgb, var(--on-panel) 65%, transparent)', marginTop: '.4rem', lineHeight: 1.5 }}>
                por mês · ou {emReais(PRECOS.annual.centavos)} por ano, que dá{' '}
                {mensalidadeDoAnual()} por mês — {descontoDoAnual()}% mais barato
              </div>
              <p style={{ fontSize: '.95rem', fontWeight: 600, lineHeight: 1.55, marginTop: '1.1rem' }}>
                Para quem vai viajar, morar ou trabalhar fora:
              </p>
              <ul className="hm-lista" style={{ color: 'color-mix(in srgb, var(--on-panel) 78%, transparent)', marginTop: '.5rem' }}>
                {pagas.map(t => (
                  <li key={t.id}>
                    <strong style={{ color: 'var(--on-panel)' }}>{t.nome}</strong> —{' '}
                    {t.promessa} ({t.modulos.length} módulos)
                  </li>
                ))}
                <li>As {n.conversas} conversas com personagem, escritas à mão</li>
                <li>As {n.musicas} músicas e o kit de bolso em PDF, que funciona sem internet</li>
              </ul>
              <div className="hm-plano-pe">
                <Link href="/cadastro?next=assinar&course=en" className="hm-cta" style={{ width: '100%' }}>
                  Assinar agora →
                </Link>
                <div style={{ textAlign: 'center', marginTop: '.9rem' }}>
                  <Link href="/ingles-para-morar-fora" className="hm-link" style={{ color: 'color-mix(in srgb, var(--on-panel) 65%, transparent)' }}>
                    Ver tudo que tem dentro →
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <p style={{ fontSize: 13.5, color: 'var(--ink3)', marginTop: '1.75rem', lineHeight: 1.6, textAlign: 'center' }}>
            Sem multa e sem fidelidade. Cancelar não apaga nada: o seu
            progresso fica.
          </p>
        </div>
      </section>


      {/* ───────────── 6. O que é, por dentro ───────────── */}
      <section className="hm-secao" style={{ background: 'var(--paper)' }}>
        <div className="hm-estreito">
          <div className="hm-lidera" style={{ textAlign: 'center' }}>
            <h2 className="hm-titulo">Uma pergunta por vez</h2>
            <p className="hm-lead" style={{ color: 'var(--ink2)', marginTop: '.7rem' }}>
              Sem parede de exercícios. Você ouve, responde, e sabe na hora se
              acertou. É isto que te espera do outro lado:
            </p>
          </div>
          <div className="hm-apoia" style={{ marginTop: '1.75rem' }}>
            <ProductPreview />
          </div>
        </div>
      </section>

      {/* ───────────── 7. Os números, contados do conteúdo ───────────── */}
      <section className="hm-secao" style={{ background: 'var(--paper)', paddingTop: 0 }}>
        <div className="hm-centro">
          <div className="hm-numeros">
            <Numero valor={geral.niveis} rotulo="níveis, do A1 ao C2" />
            <Numero valor={geral.unidades} rotulo="unidades" />
            <Numero valor={geral.exercicios} rotulo="exercícios falados" />
            <Numero valor={geral.palavras} rotulo="palavras com áudio" />
          </div>
        </div>
      </section>

      {/* ───────────── 8. Por que é assim ───────────── */}
      <section className="hm-secao">
        <div className="hm-estreito">
          <Ponto
            icon="speaker"
            title="Você ouve antes de ler"
            body="Toda palavra, frase e diálogo é falada em voz alta. Cinco tipos de atividade nascem do som: ouvir e escolher, ditado, montar a frase, achar a resposta do diálogo e dizer na outra língua."
          />
          <Ponto
            icon="headphones"
            title="No sotaque de onde você vai"
            body="Irlanda, Austrália, Reino Unido ou Estados Unidos: você escolhe, e todo o áudio passa a ser falado assim. O som sai das vozes do seu próprio aparelho, então o curso oferece só os sotaques que ele tem instalados — e diz quais faltam, em vez de trocar por outro sem avisar."
          />
          <Ponto
            icon="repeat"
            title="O que você erra volta"
            body="Errou hoje, aparece de novo amanhã. Acertou, volta daqui a três dias, depois uma semana, depois um mês — até parar de ser um erro."
          />
          <Ponto
            icon="target"
            title="Começa no seu nível, não no começo"
            body="O teste aponta a unidade exata por onde partir. Quem já sabe alguma coisa não perde tempo repetindo o que já sabe."
          />
        </div>
      </section>

      {/* ───────────── 9. Perguntas ───────────── */}
      <section className="hm-secao" style={{ background: 'var(--paper)' }}>
        <div className="hm-estreito">
          <h2 className="hm-titulo hm-lidera" style={{ marginBottom: '1.25rem' }}>
            Perguntas honestas
          </h2>
          {PERGUNTAS.map(p => (
            <details key={p.q} className="hm-faq">
              <summary>{p.q}</summary>
              <p>{p.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ───────────── 10. O pedido ───────────── */}
      <section className="hm-secao" style={{ background: 'var(--accent)', color: 'var(--on-accent)', textAlign: 'center' }}>
        <div className="hm-estreito">
          <h2 className="hm-display hm-lidera" style={{ fontSize: 'clamp(1.9rem, 6vw, 3rem)' }}>
            Comece pelo teste.
          </h2>
          <p className="hm-lead hm-apoia" style={{ opacity: .8, marginTop: '1rem', maxWidth: '30rem', marginInline: 'auto' }}>
            São {TOTAL_DE_QUESTOES} questões e dez minutos, de graça. No fim
            você recebe seu nível, o que já domina, o que falta, e a unidade
            exata por onde começar.
          </p>
          <div className="hm-apoia" style={{ marginTop: '1.9rem' }}>
            <Link href="/test?lang=en" className="hm-cta" style={{ background: 'var(--panel)', color: 'var(--on-panel)' }}>
              Fazer o teste de inglês →
            </Link>
          </div>
          <p className="hm-apoia" style={{ fontSize: 13.5, marginTop: '1.2rem', opacity: .75, lineHeight: 2 }}>
            Já sabe que vai sair do país?{' '}
            <Link href="/cadastro?next=assinar&course=en" className="hm-link" style={{ color: 'var(--on-accent)' }}>Assinar o plano</Link>
            <br />
            Não quer fazer o teste agora?{' '}
            <Link href="/cadastro?course=en" className="hm-link" style={{ color: 'var(--on-accent)' }}>Criar minha conta</Link>
            <br />
            <Link href="/test?lang=pt" className="hm-link" style={{ color: 'var(--on-accent)', fontWeight: 500 }}>
              Looking for the Portuguese course?
            </Link>
          </p>
        </div>
      </section>

      <footer className="hm-secao" style={{ textAlign: 'center', paddingTop: 'clamp(2rem, 5vw, 3rem)' }}>
        <div style={{ fontSize: 13.5, color: 'var(--ink3)', lineHeight: 2 }}>
          <div>
            Já tem conta? <Link href="/entrar" className="hm-link">Entrar</Link>
          </div>
          <div>
            Already have an account? <Link href="/entrar" className="hm-link">Sign in</Link>
          </div>
          <div>
            <Link href="/duvidas" className="hm-link" style={{ color: 'var(--ink3)', fontWeight: 500 }}>
              Dúvidas respondidas
            </Link>
          </div>
        </div>
        <div style={{ marginTop: '.75rem' }}>
          <RodapeLegal />
        </div>
        <Link
          href="/painel"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem', minHeight: 44, padding: '0 .5rem', marginTop: '.75rem', fontSize: 12, color: 'var(--ink3)', textDecoration: 'none' }}
        >
          <Icon name="key" size={14} /> Espaço do professor
        </Link>
      </footer>
    </div>
  )
}

/**
 * O texto que acende palavra por palavra conforme a página rola.
 *
 * Cada palavra recebe o seu próprio trecho da rolagem num custom property,
 * porque animação com linha de tempo de rolagem IGNORA `animation-delay` —
 * quem manda é o `animation-range`. As palavras saem de `split(' ')` e voltam
 * com o espaço, então o texto continua selecionável, copiável e lido por
 * leitor de tela como uma frase só.
 */
function Acende({ texto, de, ate }: { texto: string; de: number; ate: number }) {
  const palavras = texto.split(' ')
  const passo = (ate - de) / Math.max(palavras.length - 1, 1)
  return (
    <span className="hm-acende">
      {palavras.map((palavra, i) => (
        <span
          key={i}
          style={{
            ['--de' as string]: `${(de + i * passo).toFixed(2)}%`,
            ['--ate' as string]: `${(de + i * passo + 9).toFixed(2)}%`,
          } as CSSProperties}
        >
          {palavra}
          {i < palavras.length - 1 ? ' ' : ''}
        </span>
      ))}
    </span>
  )
}

function Numero({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <div className="hm-numero-bloco hm-apoia">
      <div className="hm-numero">{valor}</div>
      <div style={{ fontSize: '.88rem', color: 'var(--ink3)', marginTop: '.35rem', lineHeight: 1.45 }}>
        {rotulo}
      </div>
    </div>
  )
}

function Ponto({ icon, title, body }: { icon: 'speaker' | 'headphones' | 'repeat' | 'target'; title: string; body: string }) {
  return (
    <div className="hm-apoia" style={{ display: 'flex', gap: '1rem', marginBottom: '1.75rem' }}>
      <span
        style={{
          flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 40, height: 40, borderRadius: 11,
          background: 'var(--accent)', color: 'var(--on-accent)',
        }}
      >
        <Icon name={icon} size={19} />
      </span>
      <div>
        <h3 className="hm-sub">{title}</h3>
        <p style={{ fontSize: '.95rem', color: 'var(--ink2)', lineHeight: 1.7, marginTop: '.35rem' }}>{body}</p>
      </div>
    </div>
  )
}
