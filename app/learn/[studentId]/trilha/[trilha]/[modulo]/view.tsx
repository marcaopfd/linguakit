'use client'

import Link from 'next/link'
import { Icon } from '@/components/Icon'
import { NavInferior } from '@/components/NavInferior'
import type { ModuloResumo, TrilhaResumo } from '@/lib/trilhas/resumo'
import { uiStrings } from '@/lib/ui-strings'

/**
 * As lições de um módulo — e a folha daquele momento.
 *
 * O kit inteiro tem cinquenta frases e sete páginas: serve para guardar no
 * celular antes de viajar, não para abrir no balcão da imigração com fila
 * atrás. A folha do momento traz só as frases DESTE módulo, e o lugar dela é
 * aqui: é onde a pessoa já está quando o momento é este.
 */
export function LicoesDoModulo({ studentId, trilha, modulo, feitas, lang, frasesNoMomento, assinante }: {
  studentId: string
  trilha: TrilhaResumo
  modulo: ModuloResumo
  feitas: number[]
  lang: string
  /** Quantas frases a folha deste momento tem. Contado no servidor. */
  frasesNoMomento: number
  assinante: boolean
}) {
  const t = uiStrings(lang)
  const prontas = new Set(feitas)

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
      <header style={{ background: 'var(--panel)', color: 'var(--on-panel)', padding: 'calc(1.25rem + env(safe-area-inset-top, 0px)) 1.25rem 1.5rem' }}>
        <Link href={`/learn/${studentId}/trilha/${trilha.id}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 13, color: 'rgba(255,255,255,.5)', textDecoration: 'none' }}>
          ← {trilha.nome}
        </Link>
        <div style={{ fontSize: 28, marginTop: '.2rem' }}>{modulo.emoji}</div>
        <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 23, fontWeight: 700, marginTop: '.2rem' }}>
          {modulo.nome}
        </h1>
        <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,.65)', lineHeight: 1.5, marginTop: '.35rem' }}>{modulo.consegue}</p>
      </header>

      <main style={{ maxWidth: 620, margin: '0 auto', padding: '1.25rem 1rem 0', display: 'flex', flexDirection: 'column', gap: '.65rem' }}>
        {frasesNoMomento > 0 && (
          <a
            href={assinante
              ? `/api/pdf/trilha/${trilha.id}?s=${studentId}&modulo=${modulo.id}`
              : `/learn/${studentId}/assinar`}
            style={{
              display: 'flex', alignItems: 'center', gap: '.7rem',
              background: 'var(--surface)', border: '1px solid var(--border)',
              borderRadius: 14, padding: '.75rem 1rem', minHeight: 56,
              textDecoration: 'none', color: 'inherit',
            }}
          >
            <span style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: 34, height: 34, borderRadius: 9, flexShrink: 0,
              background: assinante ? 'var(--accent)' : 'var(--paper)',
              color: assinante ? 'var(--on-accent)' : 'var(--ink3)',
            }}>
              <Icon name={assinante ? 'book' : 'key'} size={17} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>
                {t.momentoTitulo(modulo.nome)}
              </span>
              <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ink3)', marginTop: 1 }}>
                {assinante ? t.momentoSub(frasesNoMomento) : `${t.momentoSub(frasesNoMomento)} ${t.kitFechado}`}
              </span>
            </span>
            <span style={{ flexShrink: 0, color: 'var(--ink3)', fontSize: 15 }}>{assinante ? '↓' : '→'}</span>
          </a>
        )}

        {modulo.licoes.map((licao, i) => (
          <Link key={licao.id} href={`/learn/${studentId}/trilha/${trilha.id}/${modulo.id}/${i}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '.95rem 1rem', display: 'flex', alignItems: 'center', gap: '.85rem' }}>
              <div style={{
                width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 14, fontWeight: 700,
                background: prontas.has(i) ? 'var(--accent)' : 'var(--paper)',
                color: prontas.has(i) ? 'var(--on-accent)' : 'var(--ink2)',
              }}>
                {prontas.has(i) ? '✓' : i + 1}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{licao.titulo}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink3)', marginTop: 2 }}>{licao.minutos} min</div>
              </div>
              <span style={{ color: 'var(--ink3)', fontSize: 18, flexShrink: 0 }}>›</span>
            </div>
          </Link>
        ))}
      </main>

      <NavInferior studentId={studentId} trilha={trilha.id} t={t} />
    </div>
  )
}
