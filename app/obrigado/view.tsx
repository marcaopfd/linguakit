'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Icon } from '@/components/Icon'
import { Rabisco } from '@/components/Rabisco'

/**
 * Três estados, e nenhum deles mente:
 *
 * - liberado: o plano já está valendo. É o caso comum.
 * - esperando: a compra foi feita mas o aviso ainda não chegou. A tela diz
 *   isso e deixa conferir de novo, em vez de fingir que deu errado.
 * - sem-sessao: não dá para saber quem é. Pede para entrar, e o plano cai
 *   na conta assim que ela abrir.
 */
export function DeVolta({ estado, studentId }: {
  estado: 'liberado' | 'esperando' | 'sem-sessao'
  studentId?: string
}) {
  const router = useRouter()
  const [conferindo, setConferindo] = useState(false)
  const [semSorte, setSemSorte] = useState(false)
  /**
   * Existe um pagamento guardado para este e-mail, e ele é de antes da conta.
   *
   * A rota responde `compraSemConta` nesse caso, em vez de "não achei": ele
   * não entra sozinho de propósito (lib/pagamento.ts), e o que o abre é o link
   * do e-mail da compra. Dizer "ainda não chegou" a quem tem o pagamento
   * registrado mandaria a pessoa esperar por uma coisa que já aconteceu.
   */
  const [semConta, setSemConta] = useState(false)
  const achou = useRef(false)

  /** Uma batida na porta. Devolve se o pagamento já apareceu. */
  const bater = useCallback(async (): Promise<boolean> => {
    if (!studentId) return false
    const res = await fetch('/api/student/pagamento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId }),
    })
    const dados = await res.json()
    if (dados.compraSemConta) setSemConta(true)
    return dados.encontrado === true
  }, [studentId])

  /**
   * CONFERE SOZINHA, sem a pessoa precisar tocar em nada.
   *
   * O aviso da Kiwify costuma chegar em segundos, mas pode chegar depois desta
   * página abrir — é o normal com Pix. Antes só existia o botão, e isso
   * empurrava o trabalho para quem acabou de pagar, no minuto em que ela está
   * mais ansiosa: ficar tocando "conferir" para ver se o dinheiro chegou.
   *
   * Intervalos que CRESCEM, somando cerca de um minuto: a janela em que o
   * aviso chega é o começo, e insistir depois disso só gastaria bateria e
   * banco à toa. Esgotado, o botão continua ali, e o texto diz o que fazer.
   *
   * Erro de rede não vira aviso na tela aqui: numa tentativa que a pessoa não
   * pediu, isso seria assustá-la com uma coisa que ela não fez.
   */
  useEffect(() => {
    if (estado !== 'esperando' || !studentId) return
    const esperas = [2500, 4000, 6000, 10000, 15000, 25000]
    let vivo = true
    const relogios: ReturnType<typeof setTimeout>[] = []
    let somado = 0

    for (const espera of esperas) {
      somado += espera
      relogios.push(setTimeout(async () => {
        if (!vivo || achou.current) return
        try {
          if (await bater()) {
            achou.current = true
            router.refresh()
          }
        } catch { /* a próxima tentativa, ou o botão */ }
      }, somado))
    }

    return () => { vivo = false; relogios.forEach(clearTimeout) }
  }, [estado, studentId, bater, router])

  async function conferir() {
    if (!studentId || conferindo) return
    setConferindo(true)
    setSemSorte(false)
    try {
      if (await bater()) {
        achou.current = true
        router.refresh()
      } else {
        setSemSorte(true)
      }
    } catch {
      setSemSorte(true)
    }
    setConferindo(false)
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
      <header style={{ position: 'relative', overflow: 'hidden', background: 'var(--panel)', color: 'var(--on-panel)', padding: '2rem 1.5rem 2.25rem' }}>
        {/* Atrás do texto e fora do caminho dele: num celular estreito o
            título ocupa a largura toda, e o rabisco cruzava por cima. */}
        <div style={{ position: 'absolute', top: -6, right: -62, opacity: .5, zIndex: 0 }} aria-hidden>
          <Rabisco largura={150} />
        </div>
        <div style={{ position: 'relative', zIndex: 1, maxWidth: 480, margin: '0 auto' }}>
          <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 27, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
            {estado === 'liberado' ? 'Pronto. Está tudo seu.' : 'Compra recebida'}
          </h1>
          <p style={{ fontSize: 14.5, color: 'rgba(242,244,233,.7)', lineHeight: 1.55, marginTop: '.5rem' }}>
            {estado === 'liberado' && 'As trilhas, as conversas, o kit de bolso e as quarenta músicas já estão abertos na sua conta.'}
            {estado === 'esperando' && 'O pagamento foi feito. O aviso da Kiwify chega em instantes — às vezes um minuto, quando é Pix.'}
            {estado === 'sem-sessao' && 'Falta uma coisa: entrar na sua conta, para a gente saber onde pôr o plano.'}
          </p>
        </div>
      </header>

      <main style={{ maxWidth: 480, margin: '0 auto', padding: '1.5rem 1.25rem 3rem' }}>
        {estado === 'liberado' && studentId && (
          <Link href={`/learn/${studentId}`} style={botao(true)}>
            Começar agora →
          </Link>
        )}

        {estado === 'esperando' && (
          <>
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>
                <Icon name="clock" size={16} /> Confirmando o pagamento
              </div>
              <p style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.55, marginTop: '.35rem' }}>
                Esta tela está conferindo sozinha e se abre assim que o aviso
                chegar. Você também não precisa ficar aqui: o plano entra na
                sua conta de qualquer jeito.
              </p>
            </div>

            <button type="button" onClick={conferir} disabled={conferindo} style={botao(!conferindo)}>
              {conferindo ? 'Conferindo…' : 'Conferir agora'}
            </button>

            {semConta ? (
              <p style={{ fontSize: 12.5, color: 'var(--ink2)', lineHeight: 1.55, marginTop: '.6rem' }}>
                O seu pagamento está registrado — ele foi feito antes desta
                conta existir. Abra o e-mail <strong>&ldquo;Recebi o seu
                pagamento — falta criar a sua conta&rdquo;</strong> e clique no
                link de lá: ele libera o plano aqui. Se não achar esse e-mail,
                me escreva e eu libero à mão.
              </p>
            ) : semSorte && (
              <p style={{ fontSize: 12.5, color: 'var(--ink2)', lineHeight: 1.55, marginTop: '.6rem' }}>
                Ainda não chegou. Pix e cartão costumam levar segundos; boleto
                leva até alguns dias úteis. Pode seguir estudando — e, se
                demorar mais que isso, use o <strong>&ldquo;já paguei e não
                liberou&rdquo;</strong> em Minha conta.
              </p>
            )}

            {studentId && (
              <Link href={`/learn/${studentId}`} style={botaoFraco()}>
                Ir para o curso
              </Link>
            )}
          </>
        )}

        {estado === 'sem-sessao' && (
          <>
            <Link href="/entrar" style={botao(true)}>
              Entrar na minha conta →
            </Link>
            <p style={{ fontSize: 12.5, color: 'var(--ink3)', lineHeight: 1.55, marginTop: '.8rem', textAlign: 'center' }}>
              Use o mesmo e-mail da compra. Se você ainda não tem conta,{' '}
              <Link href="/cadastro" style={{ color: 'var(--ink)', fontWeight: 600 }}>crie uma agora</Link>
              {' '}com esse e-mail: o plano cai nela sozinho.
            </p>
          </>
        )}
      </main>
    </div>
  )
}

function botao(ativo: boolean): React.CSSProperties {
  return {
    width: '100%', minHeight: 52, marginTop: '1rem',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: 999, border: 'none', textDecoration: 'none',
    background: ativo ? 'var(--accent)' : 'var(--border)',
    color: ativo ? 'var(--on-accent)' : 'var(--ink3)',
    fontSize: 15.5, fontWeight: 700, fontFamily: 'inherit',
    cursor: ativo ? 'pointer' : 'default',
  }
}

function botaoFraco(): React.CSSProperties {
  return {
    width: '100%', minHeight: 48, marginTop: '.6rem',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: 999, background: 'var(--surface)', textDecoration: 'none',
    border: '1px solid var(--border)', color: 'var(--ink2)',
    fontSize: 14.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
  }
}
