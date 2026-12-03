/**
 * O CSS da porta de entrada.
 *
 * Segue as mesmas regras da página de vendas — curvas fortes, tracking por
 * tamanho, movimento vindo do PAPEL do elemento, e nada escondido de quem
 * não anima. Está duplicado em vez de compartilhado de propósito: a landing
 * está no ar vendendo, e extrair um sistema comum agora significaria mexer
 * nas duas ao mesmo tempo. Quando a terceira página pedir o mesmo, aí vale a
 * extração — com duas, o custo de errar é maior que o da repetição.
 *
 * O que NÃO foi copiado de lá: o trilho horizontal e o texto que acende
 * palavra por palavra. Esta página é curta e tem outra função — ela não
 * convence, ela encaminha. Movimento demais aqui atrasaria quem já sabe para
 * onde vai.
 */
export function EstilosDaHome() {
  return (
    <style>{`
      .hm {
        --gutter: clamp(1.25rem, 5vw, 2.5rem);
        --saida: cubic-bezier(.23, 1, .32, 1);
        --regua: color-mix(in srgb, var(--ink) 11%, transparent);

        /* A altura da barra fixa, escrita UMA vez: 44px de alvo de toque
           mais os .6rem de respiro de cada lado, mais o entalhe do telefone.
           Quem precisa dela é o herói, que passa por baixo. */
        --barra: calc(44px + 1.2rem + env(safe-area-inset-top, 0px));

        /* A barra do topo é IRMÃ do herói, não filha dele: para as duas se
           encontrarem, o nome da linha de tempo tem que ser declarado no
           ancestral comum. Sem esta linha a barra nunca aparece. */
        timeline-scope: --heroi;
      }

      /* ── Tipografia: tracking específico do tamanho ── */
      .hm-display {
        font-family: var(--font-display), 'Bricolage Grotesque', sans-serif;
        font-weight: 800;
        font-size: clamp(2.1rem, 7.6vw, 3.6rem);
        letter-spacing: -0.038em;
        line-height: 1.02;
        margin: 0;
        text-wrap: balance;
      }
      .hm-titulo {
        font-family: var(--font-display), 'Bricolage Grotesque', sans-serif;
        font-weight: 800;
        font-size: clamp(1.45rem, 4.4vw, 2.1rem);
        letter-spacing: -0.028em;
        line-height: 1.1;
        margin: 0;
        text-wrap: balance;
      }
      .hm-sub {
        font-family: var(--font-display), 'Bricolage Grotesque', sans-serif;
        font-weight: 700;
        font-size: 1.05rem;
        letter-spacing: -0.018em;
        line-height: 1.25;
        margin: 0;
      }
      .hm-lead {
        font-size: clamp(1rem, 2.2vw, 1.15rem);
        line-height: 1.6;
        letter-spacing: -0.005em;
        margin: 0;
        text-wrap: pretty;
      }
      .hm-olho {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: .18em;
        text-transform: uppercase;
        line-height: 1;
      }

      /* ── Estrutura ── */
      .hm-secao { padding: clamp(2.75rem, 7vw, 4.5rem) var(--gutter); }

      /* ── A primeira seção passa POR BAIXO da barra fixa ──
         A barra tem 63px num telefone; o respiro da seção, 7vw, dá 26px a
         375px de largura. O Caramelo abria com oito pixels da cabeça atrás
         do botão Entrar — e o fundo da barra é transparente sobre o herói,
         justamente para a marca flutuar, então o cachorro aparecia POR DENTRO
         do botão.

         É max() e não soma: no computador os 4.5rem já passam da barra, e
         somar jogaria o herói 63px para baixo sem motivo. O .75rem é o
         respiro entre a barra e a primeira coisa que se lê. */
      .hm-primeira {
        padding-top: max(clamp(2.75rem, 7vw, 4.5rem), calc(var(--barra) + .75rem));
      }
      .hm-centro { max-width: 60rem; margin: 0 auto; }
      .hm-estreito { max-width: 38rem; margin: 0 auto; }

      /* Grão nas faixas escuras: superfície escura e lisa parece uma div;
         com grão parece um material. */
      .hm-grao { position: relative; isolation: isolate; }
      .hm-grao::before {
        content: '';
        position: absolute; inset: 0; z-index: -1;
        pointer-events: none; opacity: .5;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='3'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.055'/%3E%3C/svg%3E");
      }

      /* ── Botões: resposta imediata ao toque ── */
      .hm-cta {
        display: inline-flex; align-items: center; justify-content: center;
        gap: .4rem; min-height: 54px;
        padding: .85rem clamp(1.2rem, 4vw, 1.9rem);
        border-radius: 999px; text-decoration: none;
        background: var(--accent); color: var(--on-accent);
        font-size: 15.5px; font-weight: 700; letter-spacing: -0.01em;
        transition: transform 160ms var(--saida), box-shadow 220ms var(--saida);
      }
      @media (hover: hover) and (pointer: fine) {
        .hm-cta:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(0,0,0,.18); }
      }
      .hm-cta:active { transform: scale(.97); }

      /* O secundário vive sobre a faixa escura, então ele é contorno e não
         cor: dois botões cheios lado a lado disputam, e quem disputa empata. */
      .hm-cta-fantasma {
        background: transparent;
        color: var(--on-panel);
        box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--on-panel) 38%, transparent);
      }
      @media (hover: hover) and (pointer: fine) {
        .hm-cta-fantasma:hover {
          box-shadow: inset 0 0 0 1.5px var(--on-panel), 0 12px 28px rgba(0,0,0,.18);
        }
      }
      /* O mesmo botão, quando o cartão em volta já é claro. */
      .hm-cta-claro { background: var(--panel); color: var(--on-panel); }

      .hm-botoes {
        display: flex; flex-wrap: wrap; gap: .7rem;
        justify-content: center;
      }

      .hm-link {
        color: var(--ink); font-weight: 600; text-decoration: none;
        display: inline-block; padding: .5rem .25rem; margin: -.5rem -.25rem;
        transition: transform 160ms var(--saida);
      }
      .hm-link:active { transform: scale(.98); }

      /* ── A oferta ──
         O que é grátis e o que o plano abre, um ao lado do outro e com o
         mesmo peso. Antes isto eram dois parágrafos sem botão nenhum: a
         página explicava que existia um plano e não dava como assinar. */
      .hm-planos {
        display: grid;
        gap: 1rem;
        grid-template-columns: 1fr;
        align-items: start;
      }
      @media (min-width: 860px) {
        .hm-planos { grid-template-columns: 1fr 1fr; }
      }
      /* O grátis não é um cartão: é uma coluna com uma régua em cima. Dois
         retângulos iguais lado a lado é o desenho de pricing que todo site
         gerado tem, e ele achata a diferença justamente onde ela importa. */
      .hm-plano {
        display: flex; flex-direction: column;
        padding: 1.4rem 0 0;
        border-top: 2px solid color-mix(in srgb, var(--on-panel) 22%, transparent);
      }
      /* O pago é o que a página precisa vender, então ele é o que tem corpo:
         material claro, anel de acento e sombra. Ele avança um fio sobre a
         seção escura em vez de dividir espaço igual com o grátis. */
      .hm-plano--destaque {
        /* --panel, e não --surface: é material ESCURO nos dois temas, como
           todo painel deste projeto. Com --surface o cartão ficava branco no
           tema claro e o texto, escrito em cima de --on-panel, sumia. */
        background: var(--panel);
        color: var(--on-panel);
        border-top: none;
        border-radius: 22px;
        padding: clamp(1.4rem, 3.5vw, 2rem);
        box-shadow: 0 0 0 2px var(--accent), 0 24px 60px -12px rgba(0,0,0,.45);
        transition: transform 220ms var(--saida), box-shadow 260ms var(--saida);
      }
      @media (min-width: 860px) {
        .hm-plano--destaque { transform: translateY(-14px); }
      }
      @media (hover: hover) and (pointer: fine) {
        .hm-plano--destaque:hover {
          box-shadow: 0 0 0 2px var(--accent), 0 34px 70px -10px rgba(0,0,0,.5);
        }
        @media (min-width: 860px) {
          .hm-plano--destaque:hover { transform: translateY(-20px); }
        }
      }
      .hm-selo {
        display: inline-flex; align-items: center; gap: .35rem;
        align-self: flex-start;
        padding: .3rem .7rem; margin-bottom: .9rem;
        border-radius: 999px;
        background: var(--accent); color: var(--on-accent);
        font-size: 10.5px; font-weight: 700; letter-spacing: .14em;
        text-transform: uppercase; line-height: 1;
      }
      .hm-preco {
        font-family: var(--font-display), 'Bricolage Grotesque', sans-serif;
        font-weight: 800;
        font-size: clamp(2.4rem, 7vw, 3.4rem);
        letter-spacing: -0.04em;
        line-height: .95;
        margin-top: .7rem;
        font-variant-numeric: tabular-nums;
      }
      .hm-lista { list-style: none; padding: 0; margin: 1.1rem 0 0; }
      .hm-lista li {
        position: relative;
        padding-left: 1.5rem;
        margin-bottom: .6rem;
        font-size: .95rem;
        line-height: 1.55;
      }
      .hm-lista li::before {
        content: '';
        position: absolute; left: 0; top: .42em;
        width: .68rem; height: .38rem;
        border-left: 2px solid currentColor;
        border-bottom: 2px solid currentColor;
        transform: rotate(-45deg);
        opacity: .65;
      }
      /* O botão encosta no pé do cartão, para os dois ficarem na mesma linha
         mesmo quando uma das listas é mais curta. */
      .hm-plano-pe { margin-top: auto; padding-top: 1.3rem; }

      /* ── A barra que flutua ──
         Ela existe por um motivo de venda, não de enfeite: depois da
         primeira tela, a página não tinha mais nenhuma forma de assinar à
         mão. O botão do herói sai de cena e não voltava até o fim.

         Material escuro nos dois temas, como todo --panel deste projeto: ela
         passa por cima de seção clara e de seção escura, e um material que
         muda de cor no meio do caminho pisca. */
      .hm-topo {
        /* Fixa, e não grudenta. Grudenta ela OCUPA uma faixa no fluxo mesmo
           com opacidade zero, e o herói escuro abriria com um risco de creme
           em cima. */
        position: fixed;
        top: 0; left: 0; right: 0;
        z-index: 60;
        display: flex; align-items: center; justify-content: space-between;
        gap: .75rem;
        /* O entalhe do iPhone come esta faixa quando o atalho abre sem a
           barra do navegador (display: standalone, em app/manifest.ts): a
           marca e o Entrar ficavam atrás do relógio e da bateria. */
        padding: calc(.6rem + env(safe-area-inset-top, 0px)) var(--gutter) .6rem;
        background: color-mix(in srgb, var(--panel) 72%, transparent);
        backdrop-filter: blur(18px) saturate(170%);
        -webkit-backdrop-filter: blur(18px) saturate(170%);
        box-shadow: inset 0 1px 0 color-mix(in srgb, var(--on-panel) 12%, transparent),
                    0 1px 24px rgba(0,0,0,.18);
      }
      /* Translucidez é preferência do sistema: quem pediu menos recebe
         material opaco, não um vidro mais forte. */
      @media (prefers-reduced-transparency: reduce) {
        .hm-topo { background: var(--panel); backdrop-filter: none; -webkit-backdrop-filter: none; }
      }
      .hm-topo-marca {
        font-family: var(--font-display), 'Bricolage Grotesque', sans-serif;
        font-weight: 800; font-size: 15px; letter-spacing: -0.02em;
        color: var(--on-panel); text-decoration: none;
        display: inline-flex; align-items: center; min-height: 44px;
      }
      .hm-topo-grupo { display: flex; align-items: center; gap: .3rem; }
      .hm-topo-link {
        display: none; align-items: center; min-height: 44px; padding: 0 .6rem;
        font-size: 13.5px; font-weight: 600; text-decoration: none;
        color: color-mix(in srgb, var(--on-panel) 70%, transparent);
        transition: color 180ms ease;
      }
      @media (min-width: 620px) { .hm-topo-link { display: inline-flex; } }
      @media (hover: hover) and (pointer: fine) {
        .hm-topo-link:hover { color: var(--on-panel); }
      }
      .hm-cta-pequeno {
        display: inline-flex; align-items: center; justify-content: center;
        min-height: 40px; padding: .45rem 1rem;
        border-radius: 999px;
        background: var(--accent); color: var(--on-accent);
        font-size: 13.5px; font-weight: 700; letter-spacing: -0.01em;
        text-decoration: none; white-space: nowrap;
        transition: transform 160ms var(--saida);
      }
      .hm-cta-pequeno:active { transform: scale(.97); }
      /* Entrar: fantasma, e nao botao cheio. As duas acoes com o mesmo peso
         competiriam, e a que a pagina vende e assinar. Mas o contorno e
         visivel desde o topo, porque quem ja e aluno nao deve ter de rolar
         uma pagina de venda para achar a porta.

         A cor e --on-panel sobre --panel nos dois estados: enquanto o fundo
         da barra e transparente, quem esta atras e o heroi, que tambem e
         --panel. O par nao muda, entao nao ha razao nova de contraste a
         calcular aqui. */
      .hm-topo-entrar {
        display: inline-flex; align-items: center; justify-content: center;
        min-height: 40px; padding: .45rem .9rem;
        border-radius: 999px;
        border: 1px solid color-mix(in srgb, var(--on-panel) 32%, transparent);
        background: transparent;
        color: var(--on-panel);
        font-size: 13.5px; font-weight: 600; letter-spacing: -0.01em;
        text-decoration: none; white-space: nowrap;
        transition: background 180ms ease, border-color 180ms ease, transform 160ms var(--saida);
      }
      @media (hover: hover) and (pointer: fine) {
        .hm-topo-entrar:hover {
          background: color-mix(in srgb, var(--on-panel) 12%, transparent);
          border-color: color-mix(in srgb, var(--on-panel) 52%, transparent);
        }
      }
      .hm-topo-entrar:active { transform: scale(.97); }
      /* Quanto falta. Numa página desta altura, é a pergunta que faz a pessoa
         desistir no meio. */
      .hm-progresso {
        position: absolute; left: 0; right: 0; bottom: 0;
        height: 2px; background: var(--accent);
        transform: scaleX(0); transform-origin: 0 50%;
      }

      /* ── A ficha: cartão sem ser caixa ──
         Uma régua em cima e ar embaixo. Seis retângulos com borda viram uma
         planilha; seis blocos separados por régua viram uma lista editorial —
         e é essa diferença que separa uma página feita por alguém de uma
         página montada com componentes de prateleira. */
      .hm-ficha { border-top: 1px solid var(--regua); padding: 1.1rem 0 1.3rem; }
      .hm-ficha-clara { border-top-color: color-mix(in srgb, var(--on-panel) 16%, transparent); }

      /* ── O trilho dos módulos ──
         Dezoito cartões numa grade vertical são uma parede: a pessoa rola por
         cima sem ler nenhum. Em trilho ela PERCORRE — e o percurso é o próprio
         argumento da assinatura, que o produto é organizado por situação.

         No celular: rolagem de dedo com encaixe, o gesto que ela já conhece.
         No desktop: a seção prende e o trilho anda com a rolagem. */
      .hm-trilho-sticky { overflow: clip; }
      /* A rolagem de dedo é o PADRÃO, em qualquer largura: é ela que garante
         que os dezoito cartões sejam alcançáveis mesmo quando a animação não
         roda — movimento reduzido, ou navegador sem linha de tempo de
         rolagem. Só onde o trilho anda sozinho é que ela sai do caminho. */
      .hm-trilho {
        display: flex;
        gap: var(--trilho-gap, .9rem);
        padding-inline: var(--gutter);
        overflow-x: auto;
        scroll-snap-type: x mandatory;
        scroll-padding-inline: var(--gutter);
        padding-bottom: 1.1rem;
      }
      .hm-modulo {
        flex: 0 0 var(--trilho-card, 17.5rem);
        display: flex; flex-direction: column;
        /* Altura mínima para o trilho ter peso: cartões com a altura do
           próprio texto ficam desiguais e o trilho vira gráfico de barras. */
        min-height: 13.5rem;
        background: var(--surface);
        /* A cor do texto tem que ser declarada: o cartão é claro e mora
           dentro de uma seção que pinta tudo com --on-panel. Sem esta linha
           o título do módulo herda o claro da seção e some no tema claro. */
        color: var(--ink);
        border: 1px solid var(--border);
        border-radius: 18px;
        padding: 1.3rem 1.35rem;
        scroll-snap-align: center;
      }
      .hm-modulo > p { margin-top: auto; }
      .hm-trilho-regua {
        height: 2px; background: color-mix(in srgb, var(--on-panel) 16%, transparent);
        margin: clamp(1.25rem, 3vw, 2rem) var(--gutter) 0;
        position: relative; overflow: hidden;
      }
      .hm-trilho-regua::after {
        content: '';
        position: absolute; inset: 0;
        background: var(--accent);
        transform: scaleX(0); transform-origin: 0 50%;
      }
      @media (max-width: 899px) {
        .hm-trilho-regua { display: none; }
        .hm-modulo { --trilho-card: 15.5rem; }
      }

      /* ── Trilhas: o que esta página precisava destacar ──
         Elas eram uma linha de lista; agora são o bloco central. Cada uma
         ocupa espaço e diz o que entrega, porque é a resposta à pergunta que
         o visitante realmente faz: "serve para o que eu preciso?" */
      .hm-trilhas {
        display: grid;
        gap: .85rem;
        grid-template-columns: 1fr;
      }
      @media (min-width: 720px) {
        .hm-trilhas { grid-template-columns: repeat(3, 1fr); }
      }
      .hm-trilha {
        display: flex; flex-direction: column;
        min-height: 13rem;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 18px;
        padding: 1.35rem 1.4rem;
        text-decoration: none; color: inherit;
        transition: transform 180ms var(--saida), box-shadow 220ms var(--saida), border-color 180ms ease;
      }
      @media (hover: hover) and (pointer: fine) {
        .hm-trilha:hover {
          transform: translateY(-3px);
          box-shadow: 0 14px 34px rgba(0,0,0,.09);
          border-color: var(--accent-dim);
        }
      }
      .hm-trilha:active { transform: scale(.985); }
      .hm-trilha-pe { margin-top: auto; padding-top: .9rem; }

      /* ── Números ── */
      .hm-numeros {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 0 clamp(1rem, 4vw, 2.5rem);
      }
      @media (min-width: 720px) {
        .hm-numeros { grid-template-columns: repeat(4, 1fr); }
      }
      .hm-numero-bloco { border-top: 1px solid var(--regua); padding: 1rem 0 1.2rem; }
      .hm-numero {
        font-family: var(--font-display), 'Bricolage Grotesque', sans-serif;
        font-weight: 800;
        font-size: clamp(2.1rem, 5.5vw, 3rem);
        letter-spacing: -0.04em;
        line-height: .95;
        font-variant-numeric: tabular-nums;
      }

      /* ── FAQ ── */
      .hm-faq { border-bottom: 1px solid var(--regua); }
      .hm-faq summary {
        cursor: pointer; list-style: none;
        min-height: 56px; padding: 1.1rem 0;
        display: flex; align-items: center; justify-content: space-between; gap: 1rem;
        font-size: 1rem; font-weight: 600; letter-spacing: -0.012em; color: var(--ink);
      }
      .hm-faq summary::-webkit-details-marker { display: none; }
      .hm-faq summary::after {
        content: '+'; flex-shrink: 0;
        font-size: 1.4rem; line-height: 1; color: var(--ink3);
        transition: transform 220ms var(--saida), color 180ms ease;
      }
      .hm-faq[open] summary::after { transform: rotate(45deg); color: var(--ink); }
      .hm-faq p { margin: 0 0 1.2rem; font-size: .95rem; line-height: 1.7; color: var(--ink2); }

      /* ── Coreografia ──
         Papéis, não uma classe para tudo. O que lidera anda mais e demora
         mais; o que acompanha anda menos; enfeite só aparece. */
      @media (prefers-reduced-motion: no-preference) {
        .hm-entra > * {
          animation: hm-subir .6s var(--saida) both;
          animation-delay: var(--atraso, 0ms);
        }
        @keyframes hm-subir { from { opacity: 0; transform: translateY(12px); } }

        /* O título sobe de dentro de uma fenda, linha por linha. O texto está
           no HTML inteiro — quem lê com leitor de tela e quem indexa recebem a
           frase completa; só o desenho é recortado. */
        .hm-fenda { display: block; overflow: hidden; padding-bottom: .04em; }
        .hm-fenda > span {
          display: block;
          animation: hm-da-fenda .8s var(--saida) both;
          animation-delay: var(--atraso, 0ms);
        }
        @keyframes hm-da-fenda { from { transform: translateY(104%); } }
      }

      @supports (animation-timeline: view()) {
        @media (prefers-reduced-motion: no-preference) {
          .hm-lidera, .hm-apoia {
            animation: hm-rolar linear both;
            animation-timeline: view();
            animation-range: entry 3% entry 40%;
          }
          .hm-apoia { --sobe: 10px; animation-range: entry 5% entry 46%; }
          @keyframes hm-rolar {
            from { opacity: 0; transform: translateY(var(--sobe, 20px)); }
            to   { opacity: 1; transform: none; }
          }

          /* ── O texto que acende palavra por palavra ──
             Serve para ritmar a leitura da única frase que carrega a oferta.
             Cada palavra recebe o seu próprio trecho da rolagem pelo style
             inline, porque linha de tempo de rolagem IGNORA animation-delay:
             quem manda é o animation-range. O piso é 0,34 de opacidade e o
             trecho é curto — a palavra fica apagada por um instante, nunca é
             um estado de descanso. */
          .hm-acende > span {
            animation: hm-acender linear both;
            animation-timeline: view();
            animation-range: cover var(--de, 10%) cover var(--ate, 40%);
          }
          @keyframes hm-acender {
            from { opacity: .34; }
            to   { opacity: 1; }
          }

          /* ── A barra chega quando o herói sai ──
             Enquanto o herói está na tela, o botão dele está na tela: uma
             segunda cópia ali em cima seria repetição. Quando o herói sai, a
             barra materializa e assinar volta ao alcance do polegar. */
          .hm-heroi { view-timeline-name: --heroi; view-timeline-axis: block; }
          /* A barra nao chega mais inteira. Ela ja esta la, carregando a
             marca e o Entrar; o que chega e o VIDRO embaixo dela.

             Sobre o heroi o fundo e transparente, e o que se ve e marca e
             Entrar flutuando sobre o escuro. A janela inteira acontece
             durante o 'exit' do heroi, isto e, com o heroi ainda atras da
             barra — de proposito: assim o texto --on-panel nunca se vê
             trocando de fundo no meio do caminho, que e o jeito de isto
             virar um problema de contraste. */
          .hm-topo {
            animation: hm-topo-materializa linear both;
            animation-timeline: --heroi;
            animation-range: exit 10% exit 60%;
          }
          /* So o 'from'. O 'to' e o valor da regra base, que e o vidro — nao
             repetido aqui para nao haver duas verdades sobre a mesma barra. */
          @keyframes hm-topo-materializa {
            from {
              background-color: transparent;
              backdrop-filter: blur(0px) saturate(100%);
              -webkit-backdrop-filter: blur(0px) saturate(100%);
              box-shadow: none;
            }
          }
          /* Quem pediu menos translucidez nao recebe desfoque animado: a
             barra so ganha cor. Animar para 'none' nem interpola — salta. */
          @media (prefers-reduced-transparency: reduce) {
            .hm-topo { animation-name: hm-topo-materializa-opaco; }
          }
          @keyframes hm-topo-materializa-opaco {
            from { background-color: transparent; box-shadow: none; }
          }
          /* O que seria repeticao enquanto o heroi esta na tela. */
          .hm-topo-tarde {
            animation: hm-topo-chega linear both;
            animation-timeline: --heroi;
            animation-range: exit 25% exit 85%;
          }
          @keyframes hm-topo-chega {
            from { opacity: 0; transform: translateY(-6px); }
            to   { opacity: 1; transform: none; }
          }

          /* ── A linha de progresso ── */
          .hm-progresso {
            animation: hm-progredir linear both;
            animation-timeline: scroll(root block);
          }
          @keyframes hm-progredir { to { transform: scaleX(1); } }

          /* ── O preço cresce um fio ao entrar ──
             Dois por cento. Não é para a pessoa ver o movimento: é para o
             número chegar com peso em vez de já estar lá. */
          .hm-preco {
            animation: hm-preco-chega linear both;
            animation-timeline: view();
            animation-range: entry 10% entry 70%;
          }
          @keyframes hm-preco-chega {
            from { opacity: 0; transform: scale(.98); }
            to   { opacity: 1; transform: none; }
          }

          /* ── O trilho, no desktop ──
             A seção é alta; enquanto ela cobre a tela, o trilho anda. O
             deslocamento sai da CONTA do conteúdo: número de módulos vindo
             dos dados, vezes a largura de cada um, menos a tela. O min(0px,…)
             impede o trilho de andar para o lado errado se um dia sobrarem
             poucos cartões. */
          @media (min-width: 900px) {
            .hm-trilho-wrap {
              height: calc(var(--n, 18) * 32vh);
              view-timeline-name: --trilho;
              view-timeline-axis: block;
            }
            .hm-trilho-sticky {
              position: sticky; top: 0;
              height: 100vh;
              display: flex; align-items: center;
            }
            .hm-trilho {
              /* Aqui quem anda é a rolagem da página, então a rolagem de
                 dedo sai: um contêiner de rolagem animado briga com o clip
                 da faixa presa. */
              overflow: visible;
              scroll-snap-type: none;
              padding-bottom: 0;
              animation: hm-trilhar linear both;
              animation-timeline: --trilho;
              animation-range: contain 0% contain 100%;
            }
            .hm-trilho-regua::after {
              animation: hm-progredir linear both;
              animation-timeline: --trilho;
              animation-range: contain 0% contain 100%;
            }
            @keyframes hm-trilhar {
              to {
                transform: translateX(min(0px, calc(
                  100vw - var(--n, 18) * (var(--trilho-card, 17.5rem) + var(--trilho-gap, .9rem)) - var(--gutter) * 2
                )));
              }
            }
          }
        }
      }

      /* Sem suporte a linha de tempo de rolagem, ou com movimento reduzido:
         tudo visível e parado. Esta é a rede de segurança, e vem DEPOIS de
         propósito. */
      @media (prefers-reduced-motion: reduce) {
        .hm-entra > *, .hm-lidera, .hm-apoia,
        .hm-fenda > span, .hm-acende > span, .hm-preco {
          animation: none !important;
          opacity: 1 !important;
          transform: none !important;
        }
        .hm-topo { opacity: 1; transform: none; }
        .hm-topo-tarde { animation: none !important; opacity: 1 !important; transform: none !important; }
        .hm-progresso { display: none; }
      }
    `}</style>
  )
}
