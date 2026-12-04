'use client'

import { useState } from 'react'
import Link from 'next/link'
import { NavInferior } from '@/components/NavInferior'
import { uiStrings } from '@/lib/ui-strings'

export type DueItem = {
  id: string
  exerciseType: string
  question: string
  expected: string
  box: number
}

/**
 * Flashcard review: show the question, reveal the answer, let the student say
 * whether they had it. Self-assessment rather than typing, because the stored
 * items came from multiple choice as well as written answers and matching text
 * against an option label would be the wrong test.
 */
/**
 * Takes `lang` rather than a resolved UiStrings object: that object holds
 * functions (reviewDue, reviewProgress...), and functions cannot cross the
 * server/client boundary. Resolving here keeps the props serialisable.
 */
export function ReviewView({ studentId, items, total, lang, comNav }: {
  studentId: string
  items: DueItem[]
  /** Tudo que está na fila, vencido ou não. Ver o comentário em `vazio`. */
  total: number
  lang: string
  comNav: boolean
}) {
  const t = uiStrings(lang)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [saving, setSaving] = useState(false)

  const item = items[index]
  const finished = index >= items.length
  /** Concluiu de verdade: havia o que revisar e a pessoa foi até o fim. */
  const revisou = items.length > 0

  async function answer(correct: boolean) {
    if (saving || !item) return
    setSaving(true)
    // Fire-and-forget would risk losing the last answer on navigation.
    await fetch('/api/student/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, id: item.id, correct }),
    }).catch(() => {})
    setRevealed(false)
    setIndex(i => i + 1)
    setSaving(false)
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
      <div style={{ background: 'var(--panel)', color: 'var(--on-panel)', padding: 'calc(1.5rem + env(safe-area-inset-top, 0px)) 1.5rem 1.25rem' }}>
        <Link href={`/learn/${studentId}`} style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: '.35rem', fontSize: 13, color: 'rgba(255,255,255,.5)', textDecoration: 'none', marginBottom: '.75rem' }}>
          ← {t.backToCourse}
        </Link>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '1rem' }}>
          <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 24, fontWeight: 700 }}>🔁 {t.review}</h1>
          {!finished && (
            <span style={{ fontSize: 13, color: 'rgba(255,255,255,.55)' }}>{t.reviewProgress(index + 1, items.length)}</span>
          )}
        </div>
        <div style={{ marginTop: '.75rem', height: 4, background: 'rgba(255,255,255,.15)', borderRadius: 2 }}>
          <div style={{ height: 4, borderRadius: 2, background: 'rgba(255,255,255,.7)', width: `${(index / Math.max(items.length, 1)) * 100}%`, transition: 'width .3s' }} />
        </div>
      </div>

      <div style={{ padding: '1.5rem', maxWidth: 560, margin: '0 auto' }}>
        {finished ? (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '2rem 1.5rem', textAlign: 'center' }}>
            {/*
              * TRÊS TELAS VAZIAS DIFERENTES, PORQUE SÃO TRÊS COISAS.
              *
              * Havia uma só, "Revisão concluída", e ela mentia duas vezes:
              * para quem chegou com a fila vazia e para quem tem dez itens
              * esperando a vez. Desde que o teste de nivelamento semeia a
              * fila, a segunda é a primeira coisa que todo aluno novo lê
              * aqui — parabéns por um trabalho que ele não fez.
              *
              * `revisou` é o único caso de concluir de verdade: havia o que
              * revisar nesta sessão e a pessoa chegou ao fim.
              */}
            <div style={{ fontSize: 36, marginBottom: '.75rem' }}>{revisou ? '✅' : '🔁'}</div>
            <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 19, fontWeight: 700, marginBottom: '.4rem' }}>
              {revisou ? t.reviewDone : t.reviewNothingDue}
            </div>
            <div style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.55, marginBottom: '1.25rem' }}>
              {revisou ? t.reviewDoneHint : total > 0 ? t.reviewWaiting(total) : t.reviewNothingDueHint}
            </div>
            <Link href={`/learn/${studentId}`} style={{ display: 'inline-block', background: 'var(--panel)', color: 'var(--on-panel)', padding: '.75rem 1.5rem', borderRadius: 10, textDecoration: 'none', fontWeight: 600, fontSize: 14 }}>
              {t.backToCourse}
            </Link>
          </div>
        ) : (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '1.5rem' }}>
            <div style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink3)', marginBottom: '.75rem' }}>
              {item.exerciseType}
            </div>
            {/* As linhas gravadas antes de `recall` existir vieram com a
                pergunta vazia, e nenhum deploy conserta o passado: sem este
                recuo o cartão aparece em branco e o aluno não tem o que
                responder. */}
            <div style={{ fontSize: 17, lineHeight: 1.5, marginBottom: '1.25rem', color: item.question.trim() ? 'var(--ink)' : 'var(--ink3)' }}>
              {item.question.trim() || t.reviewNoQuestion}
            </div>

            {revealed ? (
              <>
                <div style={{ background: 'var(--ok-bg)', border: '1px solid #b7e4c7', borderRadius: 10, padding: '.85rem 1rem', marginBottom: '1.25rem' }}>
                  <div style={{ fontSize: 11, color: 'var(--ok-ink)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: '.2rem' }}>
                    {t.correctAnswer}
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ok-ink)' }}>{item.expected}</div>
                </div>
                <div style={{ display: 'flex', gap: '.6rem' }}>
                  <button onClick={() => answer(false)} disabled={saving} style={{ flex: 1, padding: '.85rem', borderRadius: 10, border: '1.5px solid var(--red)', background: 'var(--surface)', color: 'var(--red)', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: saving ? 'default' : 'pointer' }}>
                    ✗ {t.missedIt}
                  </button>
                  <button onClick={() => answer(true)} disabled={saving} style={{ flex: 1, padding: '.85rem', borderRadius: 10, border: 'none', background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: saving ? 'default' : 'pointer' }}>
                    ✓ {t.gotIt}
                  </button>
                </div>
              </>
            ) : (
              <button onClick={() => setRevealed(true)} style={{ width: '100%', padding: '.85rem', borderRadius: 10, border: 'none', background: 'var(--panel)', color: 'var(--on-panel)', fontSize: 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
                {t.showAnswer}
              </button>
            )}
          </div>
        )}

        <div style={{ fontSize: 12, color: 'var(--ink3)', textAlign: 'center', marginTop: '1rem', lineHeight: 1.5 }}>
          {t.reviewExplain}
        </div>
      </div>

      {/*
        * A BARRA DE BAIXO TAMBÉM AQUI, e isto é um beco sem saída fechado.
        *
        * A barra tem quatro abas e duas delas apontam para esta tela e para
        * a palavra do dia — ela até acende a aba certa ao chegar. Só que
        * estas duas telas não desenhavam a barra. Ou seja: a pessoa tocava
        * "Revisão", a barra sumia debaixo do dedo dela, e voltar só pelo
        * botão de voltar do navegador — que no atalho instalado na tela de
        * início do iPhone não existe.
        */}
      {comNav && <NavInferior studentId={studentId} t={t} />}
    </div>
  )
}
