'use client'

import Link from 'next/link'
import { Icon } from '@/components/Icon'
import type { Atalho, UnidadeApontada } from '@/lib/atalhos'
import type { UiStrings } from '@/lib/ui-strings'

/**
 * O painel do portal: um cartão largo para retomar, e a grade de quadrados.
 *
 * O cartão de retomar é sozinho e maior porque, de tudo que esta tela
 * oferece, há uma coisa que quase todo mundo veio fazer: continuar. Dar a ele
 * o mesmo tamanho dos outros seria esconder a resposta no meio da pergunta.
 *
 * Os quadrados vêm depois, todos iguais entre si de propósito: a partir dali
 * não há uma resposta certa, e fingir que há — pintando um deles — só
 * empurraria a pessoa para onde ela não ia.
 */

export function CartaoRetomar({ unidade, href, t, tudoFeito }: {
  unidade: UnidadeApontada | null
  href: string
  t: UiStrings
  tudoFeito: boolean
}) {
  if (!unidade) return null

  return (
    <Link href={href} className="lk-retomar" style={{ textDecoration: 'none', color: 'inherit' }}>
      <div className="lk-retomar-caixa">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="lk-retomar-etiqueta">
            {tudoFeito ? t.retomarTudoFeito : t.retomarEtiqueta}
          </div>
          <div className="lk-retomar-titulo">{unidade.unidadeTitulo}</div>
          <div className="lk-retomar-onde">
            {t.retomarOnde(unidade.moduloLabel, 'Unidade ' + (unidade.unidadeIndice + 1))}
          </div>
        </div>
        <span className="lk-retomar-botao" aria-hidden>
          {t.retomarBotao} →
        </span>
      </div>
    </Link>
  )
}

export function GradeDeAtalhos({ atalhos, t }: { atalhos: Atalho[]; t: UiStrings }) {
  return (
    <section aria-labelledby="lk-painel-titulo">
      <div className="lk-painel-cabeca">
        <h2 id="lk-painel-titulo" className="lk-painel-titulo">{t.painelTitulo}</h2>
        <p className="lk-painel-sub">{t.painelSub}</p>
      </div>

      <div className="lk-grade lk-escada">
        {atalhos.map(a => (
          <Link
            key={a.id}
            href={a.href}
            className={'lk-quadrado' + (a.destaque ? ' lk-quadrado-aceso' : '')}
          >
            <span className="lk-quadrado-chip" aria-hidden>
              <Icon name={a.icone} size={22} />
            </span>
            <span className="lk-quadrado-fundo">
              <span className="lk-quadrado-titulo">{a.titulo}</span>
              <span className="lk-quadrado-sub">{a.sub}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
