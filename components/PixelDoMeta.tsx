'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { PRECOS } from '@/lib/precos'
import {
  CHAVE_DO_CONSENTIMENTO,
  devePerguntar,
  EVENTO_DE_REVISAO,
  lerEstado,
  podeRastrear,
  registrar,
  type Estado,
  type Resposta,
} from '@/lib/consentimento'

/**
 * O pixel do Meta, e a pergunta que tem de vir antes dele.
 *
 * O ID vem de `NEXT_PUBLIC_META_PIXEL_ID`. SEM a variável, nada disto
 * existe: nem script, nem banner. É de propósito — quem clona o repositório
 * e roda local não deve ser perguntado sobre um rastreador que não vai
 * carregar, e o site volta a ser o que era com uma variável a menos.
 *
 * O `<Script>` só é renderizado depois do "sim". Não adianta carregar com
 * `fbq('consent','revoke')` e liberar depois: o script já teria sido
 * baixado do facebook.net, e só isso já entrega o IP da pessoa a quem ela
 * ainda não autorizou nada.
 *
 * ONDE ELE NÃO ENTRA: nas telas privadas. `fbq('track','PageView')` manda a
 * URL da página para o Meta, e a URL do portal é `/learn/<id>` — esse id é a
 * CREDENCIAL do aluno, o "hoje este link é o seu único jeito de voltar".
 * Mandá-lo para o Meta é entregar a chave do curso de cada aluno a um
 * terceiro, e qualquer um com o registro na mão entraria na conta. O mesmo
 * vale para o painel do professor e para a tela de login. Em `/learn`,
 * `/painel`, `/students` e `/login` o script não carrega — não é "não
 * dispara evento": não carrega, porque só baixar do facebook.net já entrega
 * o IP e o Referer.
 *
 * O QUE O PIXEL NÃO VÊ, e vale saber antes de confiar no painel do Meta: a
 * compra acontece no domínio da Kiwify, fora daqui. O último evento que
 * este pixel enxerga é `InitiateCheckout` — o clique para pagar. Quem sabe
 * das vendas de verdade é o webhook, e é por isso que a tabela "De onde
 * vieram" no painel existe mesmo com o pixel instalado.
 */

const ID = process.env.NEXT_PUBLIC_META_PIXEL_ID

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue?: unknown[] }
  }
}

/** As telas onde o rastreador não entra. Ver o comentário acima. */
const PRIVADAS = ['/learn', '/painel', '/students', '/login']

export function PixelDoMeta() {
  const [estado, setEstado] = useState<Estado>('nao-perguntado')
  const [montado, setMontado] = useState(false)
  const caminho = usePathname()

  useEffect(() => {
    setMontado(true)
    try {
      setEstado(lerEstado(localStorage.getItem(CHAVE_DO_CONSENTIMENTO)))
    } catch {
      /* armazenamento bloqueado: fica em nao-perguntado e nada carrega */
    }
  }, [])

  // Quem clicou em "alterar minha escolha" na política. O botão já apagou o
  // registro; aqui o banner só volta a aparecer.
  useEffect(() => {
    const rever = () => setEstado('nao-perguntado')
    window.addEventListener(EVENTO_DE_REVISAO, rever)
    return () => window.removeEventListener(EVENTO_DE_REVISAO, rever)
  }, [])

  const responder = useCallback((resposta: Resposta) => {
    setEstado(resposta)
    try {
      localStorage.setItem(CHAVE_DO_CONSENTIMENTO, JSON.stringify(registrar(resposta)))
    } catch {
      /* a escolha vale nesta visita mesmo sem conseguir guardar */
    }
  }, [])

  // Sem ID configurado o site é exatamente o que era antes: sem rastreador e
  // sem banner. Sem `montado`, nada desenha no servidor — o banner não pode
  // piscar para quem já respondeu.
  if (!ID || !montado) return null

  // Nem script nem banner numa tela privada: perguntar sobre cookie de
  // anúncio no meio da aula também não faz sentido.
  if (PRIVADAS.some(p => caminho === p || caminho?.startsWith(p + '/'))) return null

  return (
    <>
      {podeRastrear(estado) && (
        <>
          <Script id="meta-pixel" strategy="afterInteractive">
            {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${ID}');`}
          </Script>
          <PageView caminho={caminho} />
        </>
      )}

      {devePerguntar(estado) && <Banner onResponder={responder} />}
    </>
  )
}

/**
 * Um `PageView` por página, inclusive nas trocas de rota do Next.
 *
 * O `fbq('track','PageView')` estava dentro do script de init, que roda uma
 * vez só. Num site de App Router, a pessoa entra na home, vai para a página
 * de vendas, abre uma dúvida e volta — e o Meta via UMA visita de uma página.
 * Todo o funil ficava deformado: o painel mostrava gente entrando e nunca
 * andando, e é esse número que decide quanto se gasta por dia.
 *
 * Separado do init de propósito: o init tem que acontecer uma vez, o
 * PageView tem que acontecer sempre. Juntos, um dos dois fica errado.
 */
function PageView({ caminho }: { caminho: string | null }) {
  useEffect(() => {
    /*
     * `fbq` JÁ EXISTE quando este efeito roda, e isto foi MEDIDO em vez de
     * suposto — a suspeita era a oposta.
     *
     * O `next/script` com `afterInteractive` injeta o snippet de dentro de um
     * `useEffect` seu (node_modules/next/dist/client/script.js, `loadScript`),
     * e um `<script>` em linha executa no momento do `appendChild`. O
     * `<Script>` vem antes do `<PageView>` nesta árvore, e o React roda os
     * efeitos na ordem dos filhos — então o snippet corre PRIMEIRO, sempre.
     *
     * Instrumentando os dois lados e recarregando a página com o
     * consentimento já dado, que é o pior caso:
     *
     *     [prova] 2. snippet rodou, fbq = function
     *     [prova] 1. efeito do PageView, fbq = function
     *
     * Por isso o `?.` fica: ele é o cinturão para o caso que não se conhece,
     * não o remendo de um que se conhece. A fila interna do `fbq`
     * (`n.queue`) cobre a outra espera, a do fbevents.js remoto.
     */
    window.fbq?.('track', 'PageView')
  }, [caminho])

  return null
}

/**
 * O banner.
 *
 * Os dois botões têm o mesmo tamanho e o mesmo peso de propósito. "Recusar"
 * apagado ao lado de um "Aceitar" grande e verde é o padrão da internet
 * inteira e é consentimento viciado — a pessoa clica no que o olho acha
 * primeiro, não no que ela quis.
 */
function Banner({ onResponder }: { onResponder: (r: Resposta) => void }) {
  return (
    <div
      role="dialog"
      aria-label="Cookies de anúncio"
      style={{
        position: 'fixed', left: '1rem', right: '1rem', zIndex: 200,
        // No iPhone sem isto o aviso encosta na barrinha de gesto, e o
        // "Recusar" fica no mesmo lugar em que o dedo fecha o aplicativo.
        bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
        maxWidth: 560, margin: '0 auto',
        background: 'var(--panel)', color: 'var(--on-panel)',
        border: '1px solid color-mix(in srgb, var(--on-panel) 18%, transparent)',
        borderRadius: 16, padding: '1.1rem 1.2rem',
        boxShadow: '0 18px 44px rgba(0,0,0,.28)',
      }}
    >
      <div style={{ fontSize: 14, lineHeight: 1.6, marginBottom: '.9rem' }}>
        Usamos um cookie do Facebook para saber quais anúncios trazem alunos. É
        só para isso, e o curso funciona igual se você recusar.{' '}
        <a
          href="/privacidade"
          style={{ color: 'var(--accent)', textDecoration: 'underline', textUnderlineOffset: 2 }}
        >
          O que ele guarda
        </a>
        .
      </div>
      <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
        <button
          onClick={() => onResponder('recusado')}
          style={{
            flex: '1 1 140px', minHeight: 44, borderRadius: 999,
            border: '1px solid color-mix(in srgb, var(--on-panel) 34%, transparent)',
            background: 'transparent', color: 'var(--on-panel)',
            fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
          }}
        >
          Recusar
        </button>
        <button
          onClick={() => onResponder('aceito')}
          style={{
            flex: '1 1 140px', minHeight: 44, borderRadius: 999, border: 'none',
            background: 'var(--accent)', color: 'var(--on-accent)',
            fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
          }}
        >
          Aceitar
        </button>
      </div>
    </div>
  )
}

export type EventoDoFunil = 'ViewContent' | 'Lead' | 'CompleteRegistration' | 'InitiateCheckout'

/**
 * Avisa o pixel de um passo do funil, com quanto ele vale.
 *
 * SEM VALOR, O META NÃO APRENDE. Um evento pelado diz "aconteceu alguma
 * coisa"; com `value` e `currency` ele entra no cálculo de retorno e o
 * algoritmo passa a procurar quem converte, e não quem clica. Os eventos
 * saíam pelados, e o `content_name` também faltava — então as campanhas não
 * tinham como ser comparadas entre si no painel.
 *
 * O VALOR É O DO PLANO, e vem de `lib/precos.ts`, nunca escrito à mão aqui:
 * no dia em que o preço mudar, um número cravado neste arquivo passaria a
 * ensinar o Meta a mirar na margem errada, calado.
 *
 * NÃO DISPARA EM TELA PRIVADA, e esta parte é o conserto de um vazamento.
 * O script do pixel já não carregava em `/learn`, `/painel`, `/students` e
 * `/login` — porque `/learn/<id>` tem o id do aluno na URL, e o `fbq` manda
 * a URL da página junto com todo evento. Só que `avisarPixel` não sabia
 * disso: quem chegasse à tela de planos por navegação interna já tinha o
 * `fbq` carregado da página pública anterior, e o evento ia, levando o id
 * junto. A regra agora é a mesma nos dois lugares.
 *
 * Silenciosa quando não há pixel — porque não foi configurado, ou porque a
 * pessoa recusou. Nenhuma tela precisa saber qual dos dois é.
 */
export function avisarPixel(evento: EventoDoFunil, nome?: string): void {
  try {
    if (PRIVADAS.some(p => location.pathname === p || location.pathname.startsWith(p + '/'))) return

    /*
     * O CONSENTIMENTO, LIDO DE NOVO AQUI.
     *
     * `window.fbq?.()` parecia bastar: sem o "sim" o `<Script>` não é
     * renderizado, e sem script não há `fbq`. Só que REVOGAR não desfaz o
     * que já carregou — desmontar o `<Script>` não apaga `window.fbq` da
     * página. Então: a pessoa aceita, navega, vai à política, clica em
     * "alterar minha escolha", responde "Recusar" — e o próximo clique em
     * "assinar" ainda mandava `InitiateCheckout` para o Meta, porque o `fbq`
     * continuava ali. Rastreamento depois da recusa, que é exatamente o que
     * o art. 8º, §5º da LGPD proíbe (ver lib/consentimento.ts).
     *
     * `PageView` não precisa disto: ele só é renderizado enquanto o estado
     * de React permite rastrear, e a revogação o desmonta na hora.
     */
    if (!podeRastrear(lerEstado(localStorage.getItem(CHAVE_DO_CONSENTIMENTO)))) return

    window.fbq?.('track', evento, {
      value: PRECOS.annual.centavos / 100,
      currency: 'BRL',
      content_name: nome ?? 'LinguaKit',
    })
  } catch {
    /* o funil não para por causa de um pixel */
  }
}
