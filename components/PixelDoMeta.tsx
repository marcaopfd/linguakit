'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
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
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${ID}');fbq('track','PageView');`}
        </Script>
      )}

      {devePerguntar(estado) && <Banner onResponder={responder} />}
    </>
  )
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
        position: 'fixed', left: '1rem', right: '1rem', bottom: '1rem', zIndex: 200,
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

/**
 * Avisa o pixel de um passo do funil.
 *
 * Silenciosa quando não há pixel — porque não foi configurado, ou porque a
 * pessoa recusou. Nenhuma tela precisa saber qual dos dois é.
 */
export function avisarPixel(evento: 'CompleteRegistration' | 'InitiateCheckout' | 'Lead'): void {
  try {
    window.fbq?.('track', evento)
  } catch {
    /* o funil não para por causa de um pixel */
  }
}
