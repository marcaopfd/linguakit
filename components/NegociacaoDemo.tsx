'use client'

import { useState, type CSSProperties } from 'react'

/**
 * A negociação do mercado, jogável na página de vendas.
 *
 * POR QUE INTERATIVA. A seção promete "o vendedor pede 800, você tem três
 * cortes" e mostrava três frases paradas numa tela de celular desenhada. Quem
 * lê entende a ideia; quem CLICA entende o produto — que a escolha muda o
 * preço, que a frase educada corta mais do que a frase agressiva, e que uma
 * rodada não chega na meta. É a única coisa desta página que o visitante pode
 * experimentar antes de criar conta, e custa um clique.
 *
 * POR QUE OS DADOS VÊM DE FORA. `lib/trilhas/simulacoes.ts` é `server-only`:
 * são seis conversas pagas e elas não podem entrar no pacote do navegador
 * (ver tests/paywall-no-bundle.test.ts, que conta as três vezes em que
 * vazaram). Então este componente não importa nada de lá — ele recebe a
 * abertura e os três cortes como texto, e a página de vendas, que é
 * servidor, é quem os escreve. O que está aqui é o primeiro turno, o mesmo
 * que a seção já mostrava: amostra, não a conversa.
 *
 * Os números são os de verdade (`precoInicial: 800`, `meta: 550`, e os
 * cortes de 130, 110 e 10 do segundo turno). A conta é a mesma de
 * `precoApos`: subtrair o corte, nunca abaixo do mínimo do vendedor.
 */

export type CorteDemo = {
  /** O que o aluno diz, em inglês. */
  texto: string
  /** O nome da jogada, em português — é o que a tela ensina. */
  nota: string
  /** Quanto esse corte tira do preço. */
  corta: number
  /** A resposta do vendedor; `{preco}` vira o preço novo. */
  resposta: string
}

export function NegociacaoDemo({
  moeda, precoPedido, precoAgora, precoMinimo, meta, aberturas, cortes,
}: {
  moeda: string
  /** O que ele pediu quando a conversa começou — 800. */
  precoPedido: number
  /** Onde o preço está depois dos balões de abertura — 740. */
  precoAgora: number
  precoMinimo: number
  meta: number
  /** Os balões que já aconteceram, na ordem. */
  aberturas: { quem: 'vendedor' | 'voce'; texto: string }[]
  cortes: CorteDemo[]
}) {
  const [escolhido, setEscolhido] = useState<number | null>(null)

  const corte = escolhido === null ? null : cortes[escolhido]
  const preco = Math.max(precoMinimo, precoAgora - (corte?.corta ?? 0))
  const bateu = preco <= meta

  return (
    <div className="lp-fone">
      <div className="lp-fone-tela" style={{ padding: '1.15rem' }}>
        <div className="lp-olho" style={{ color: 'var(--ink3)', fontSize: 10.5 }}>
          Mercado · pechinchar
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: '.5rem', marginTop: '.5rem' }}>
          <span
            // O preço é o placar. Quando ele muda sem avisar, um leitor de
            // tela não fica sabendo — e é justamente a informação da tela.
            aria-live="polite"
            style={{
              fontSize: 27, fontWeight: 800, letterSpacing: '-0.035em',
              color: bateu ? 'var(--green, var(--accent-ink))' : 'inherit',
              transition: 'color .25s ease',
            }}
          >
            {moeda}{preco}
          </span>
          <span style={{ fontSize: 12, color: 'var(--ink3)' }}>
            pediu {moeda}{precoPedido} · meta {moeda}{meta}
          </span>
        </div>

        {aberturas.map((fala, i) => (
          <Balao key={fala.texto} quem={fala.quem} texto={fala.texto} de={14 + i * 7} />
        ))}

        {corte && <Balao quem="voce" texto={corte.texto} de={0} parado />}
        {corte && (
          <Balao
            quem="vendedor"
            texto={corte.resposta.replace('{preco}', String(preco))}
            de={0}
            parado
          />
        )}

        {escolhido === null ? (
          <>
            <div
              className="lp-turno lp-olho"
              style={{ marginTop: '1rem', color: 'var(--ink3)', fontSize: 10.5, ['--de' as string]: '35%', ['--ate' as string]: '43%' } as CSSProperties}
            >
              Sua vez — escolha uma
            </div>
            {cortes.map((c, i) => (
              <button
                key={c.texto}
                type="button"
                onClick={() => setEscolhido(i)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left',
                  marginTop: '.4rem', padding: '.6rem .65rem', borderRadius: 11,
                  minHeight: 44,
                  background: 'var(--surface)',
                  border: '1.5px solid var(--border)',
                  font: 'inherit', cursor: 'pointer',
                }}
              >
                <span lang="en" style={{ display: 'block', fontSize: 12.5, color: 'var(--ink)' }}>{c.texto}</span>
                <span style={{ display: 'block', fontSize: 10.5, color: 'var(--ink3)', marginTop: 1 }}>{c.nota}</span>
              </button>
            ))}
          </>
        ) : (
          <div style={{ marginTop: '.9rem' }}>
            <div style={{ fontSize: 11.5, color: 'var(--ink2)', lineHeight: 1.5 }}>
              <strong>{corte!.nota}</strong> — cortou {moeda}{corte!.corta}.{' '}
              {bateu
                ? 'Você bateu a meta.'
                : `Faltam ${moeda}${preco - meta} para a meta, e ainda há turnos.`}
            </div>
            <button
              type="button"
              onClick={() => setEscolhido(null)}
              style={{
                marginTop: '.7rem', minHeight: 44, width: '100%',
                padding: '.55rem .7rem', borderRadius: 11,
                background: 'transparent', border: '1.5px solid var(--border)',
                font: 'inherit', fontSize: 12, color: 'var(--ink2)', cursor: 'pointer',
              }}
            >
              Tentar outro corte
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Um balão da conversa.
 *
 * `parado` existe para os balões que NASCEM de um clique: a animação daqui é
 * movida pela rolagem da página, e um balão que aparece no meio da tela já
 * rolada ficaria invisível esperando um gesto que não vem.
 */
function Balao({ quem, texto, de, parado }: {
  quem: 'vendedor' | 'voce'
  texto: string
  de: number
  parado?: boolean
}) {
  const meu = quem === 'voce'
  return (
    <div
      className={parado ? undefined : 'lp-turno'}
      style={{
        display: 'flex', justifyContent: meu ? 'flex-end' : 'flex-start', marginTop: '.55rem',
        ...(parado ? {} : { ['--de' as string]: `${de}%`, ['--ate' as string]: `${de + 8}%` }),
      } as CSSProperties}
    >
      <div
        lang="en"
        style={{
          maxWidth: '86%', fontSize: 12.5, lineHeight: 1.45,
          padding: '.55rem .7rem', borderRadius: 13,
          background: meu ? 'var(--accent)' : 'var(--surface)',
          color: meu ? 'var(--on-accent)' : 'var(--ink)',
          border: meu ? 'none' : '1px solid var(--border)',
        }}
      >
        {texto}
      </div>
    </div>
  )
}
