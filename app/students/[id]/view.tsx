'use client'

import { useEffect, useState } from 'react'
import { levelTone } from '@/lib/levels'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import type { ModuleSummary } from '@/lib/curriculum-index'

type Attempt = {
  moduleId: string
  unitIndex: number
  itemKey: string
  exerciseType: string
  question: string
  answer: string
  expected: string
  correct: boolean
  answeredAt: string
}

type StudentDetail = {
  id: string
  name: string
  course?: string | null
  createdAt: string
  testResult?: {
    level: string
    levelName: string
    course: string
    pct: number
    totalScore: number
  }
  lessons: { moduleId: string; unitIndex: number; completedAt: string }[]
}


export function StudentDetailView({ ptModules, enModules }: { ptModules: ModuleSummary[]; enModules: ModuleSummary[] }) {
  const { id } = useParams<{ id: string }>()
  const [student, setStudent] = useState<StudentDetail | null>(null)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/students/${id}`)
      .then(r => r.json())
      .then(data => { setStudent(data.student); setLoading(false) })
      .catch(() => setLoading(false))

    fetch(`/api/attempts?studentId=${encodeURIComponent(id)}`)
      .then(r => r.json())
      .then(data => setAttempts(data.attempts ?? []))
      .catch(() => {})
  }, [id])

  if (loading) return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)' }}>
      <div style={{ fontSize: 14, color: 'var(--ink3)' }}>Carregando...</div>
    </div>
  )
  if (!student) return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)' }}>
      <div style={{ fontSize: 14, color: 'var(--ink3)' }}>Aluno não encontrado.</div>
    </div>
  )

  const isEN = (student.course ?? student.testResult?.course) === 'en'
  const modules = isEN ? enModules : ptModules
  const completedSet = new Set(student.lessons.map(l => `${l.moduleId}-${l.unitIndex}`))
  /* O par bg/ink, e não só o ink: este selo fica no cabeçalho --panel,
     que é escuro nos dois temas, e no tema claro a cor do nível é escura.
     Era texto escuro sobre quase preto. Ver o comentário igual em
     app/learn/[studentId]/view.tsx. */
  const lvl = student.testResult ? levelTone(student.testResult.level) : null

  const unitTitle = (moduleId: string, unitIndex: number) => {
    const mod = modules.find(m => m.id === moduleId)
    const unit = mod?.units[unitIndex]
    return unit ? `${mod!.label} · ${unit.title}` : `${moduleId.toUpperCase()} · unit ${unitIndex + 1}`
  }

  const totalUnits = modules.reduce((s, m) => s + m.units.length, 0)
  // A mesma conta do painel do aluno, pelo mesmo motivo: as lições de trilha
  // vivem na mesma tabela e não são unidades deste curso. Ver o comentário em
  // app/learn/[studentId]/view.tsx.
  const totalDone = modules.reduce(
    (s, m) => s + m.units.filter((_, i) => completedSet.has(`${m.id}-${i}`)).length,
    0,
  )
  const overallPct = totalUnits > 0 ? Math.round((totalDone / totalUnits) * 100) : 0

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
      {/* Header */}
      <div style={{ background: 'var(--panel)', color: 'var(--on-panel)', padding: '2rem 1.5rem 1.5rem' }}>
        <Link href="/students" style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem', fontSize: 13, color: 'rgba(255,255,255,.5)', textDecoration: 'none', marginBottom: '1rem' }}>
          ← Alunos
        </Link>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 26, fontWeight: 700, marginBottom: '.4rem' }}>{student.name}</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
              {student.testResult ? (
                <>
                  <span style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 18, fontWeight: 700, color: lvl?.ink ?? 'var(--on-panel)', background: lvl?.bg ?? 'rgba(255,255,255,.12)', borderRadius: 8, padding: '.1rem .6rem' }}>
                    {student.testResult.level}
                  </span>
                  <span style={{ fontSize: 13, color: 'rgba(255,255,255,.55)' }}>{student.testResult.levelName}</span>
                  <span style={{ fontSize: 12, padding: '.1rem .45rem', borderRadius: 5, fontWeight: 600,
                    background: isEN ? 'rgba(154,79,10,.35)' : 'rgba(26,92,158,.35)',
                    color: isEN ? '#f5c899' : '#a8d0f0'
                  }}>
                    {isEN ? '🇺🇸 EN' : '🇧🇷 PT'}
                  </span>
                </>
              ) : (
                <span style={{ fontSize: 13, color: 'rgba(255,255,255,.5)' }}>Sem resultado de teste</span>
              )}
            </div>
          </div>
          <Link href={`/learn/${student.id}`} target="_blank" style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '.4rem', padding: '.5rem 1rem', background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.2)', borderRadius: 10, color: 'var(--on-panel)', textDecoration: 'none', fontSize: 13, fontWeight: 600 }}>
            🔗 Curso do aluno
          </Link>
        </div>

        {/* Overall progress bar */}
        <div style={{ marginTop: '1.1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(255,255,255,.5)', marginBottom: '.3rem' }}>
            <span>Progresso geral</span>
            <span>{totalDone}/{totalUnits} units · {overallPct}%</span>
          </div>
          <div style={{ height: 6, background: 'rgba(255,255,255,.12)', borderRadius: 3 }}>
            <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,.65)', width: `${overallPct}%`, transition: 'width .6s' }} />
          </div>
        </div>
      </div>

      {/* O que o aluno errou */}
      <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 700, margin: '0 auto' }}>
        <WeakSpots attempts={attempts} unitTitle={unitTitle} />
      </div>

      {/* Module cards */}
      <div style={{ padding: '1.5rem', maxWidth: 700, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '.85rem' }}>
        {modules.map(mod => {
          const modDone = mod.units.filter((_, i) => completedSet.has(`${mod.id}-${i}`)).length
          const modPct = Math.round((modDone / mod.units.length) * 100)
          const status: 'complete' | 'in-progress' | 'not-started' =
            modDone === mod.units.length ? 'complete' : modDone > 0 ? 'in-progress' : 'not-started'

          return (
            <div key={mod.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>
              {/* Module header */}
              <div style={{ padding: '.9rem 1.1rem', display: 'flex', alignItems: 'center', gap: '.85rem' }}>
                <div style={{ width: 42, height: 42, borderRadius: 8, background: levelTone(mod.id).bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 15, fontWeight: 700, color: levelTone(mod.id).ink, flexShrink: 0 }}>
                  {mod.label}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '.45rem', marginBottom: '.25rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{mod.emoji} {mod.name}</span>
                    <span style={{ fontSize: 11, padding: '.1rem .4rem', borderRadius: 5, fontWeight: 600,
                      background: status === 'complete' ? 'var(--green-light)' : status === 'in-progress' ? 'var(--gold-light)' : 'var(--border)',
                      color: status === 'complete' ? 'var(--green)' : status === 'in-progress' ? 'var(--note-ink)' : 'var(--ink3)'
                    }}>
                      {status === 'complete' ? '✓ Completo' : status === 'in-progress' ? '⏳ Em progresso' : '· Não iniciado'}
                    </span>
                  </div>
                  <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, marginBottom: '.2rem' }}>
                    <div style={{ height: 4, borderRadius: 2, background: levelTone(mod.id).bar, width: `${modPct}%`, transition: 'width .6s' }} />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--ink3)' }}>{modDone}/{mod.units.length} units · {modPct}%</div>
                </div>
              </div>

              {/* Unit grid */}
              <div style={{ borderTop: '1px solid var(--border)', background: 'var(--cream)', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))', gap: '.3rem', padding: '.7rem' }}>
                {mod.units.map((unit, i) => {
                  const done = completedSet.has(`${mod.id}-${i}`)
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '.4rem', padding: '.4rem .6rem', borderRadius: 7, background: done ? 'var(--green-light)' : 'var(--surface)', border: `1px solid ${done ? 'var(--green)' : 'var(--border)'}` }}>
                      <span style={{ fontSize: 13, flexShrink: 0, color: done ? 'var(--green)' : 'var(--border)' }}>
                        {done ? '✓' : '○'}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: done ? 600 : 400, color: done ? 'var(--green)' : 'var(--ink3)', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {unit.title}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function WeakSpots({ attempts, unitTitle }: { attempts: Attempt[]; unitTitle: (m: string, u: number) => string }) {
  const [showAll, setShowAll] = useState(false)

  if (attempts.length === 0) {
    return (
      <div style={{ background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: 12, padding: '1.25rem', textAlign: 'center' }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: '.3rem' }}>Nenhum exercício respondido ainda</div>
        <div style={{ fontSize: 12.5, color: 'var(--ink3)', lineHeight: 1.5 }}>
          Assim que o aluno responder os exercícios de uma lição, os erros dele aparecem aqui.
        </div>
      </div>
    )
  }

  const wrong = attempts.filter(a => !a.correct)
  const pct = Math.round(((attempts.length - wrong.length) / attempts.length) * 100)
  const accuracyColor = pct >= 80 ? 'var(--green)' : pct >= 60 ? '#9a4f0a' : 'var(--red)'

  // Acerto por tipo de exercício — mostra se o problema é gramática, vocabulário ou produção.
  const types = new Map<string, { total: number; right: number }>()
  for (const a of attempts) {
    const t = types.get(a.exerciseType) ?? { total: 0, right: 0 }
    t.total++
    if (a.correct) t.right++
    types.set(a.exerciseType, t)
  }

  const visible = showAll ? wrong : wrong.slice(0, 8)

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
      <div style={{ padding: '.9rem 1.1rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 16, fontWeight: 700 }}>🎯 Pontos fracos</div>
          <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 1 }}>
            {attempts.length} exercício{attempts.length !== 1 ? 's' : ''} respondido{attempts.length !== 1 ? 's' : ''} · {wrong.length} erro{wrong.length !== 1 ? 's' : ''}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 22, fontWeight: 700, color: accuracyColor }}>{pct}%</div>
          <div style={{ fontSize: 11, color: 'var(--ink3)' }}>de acerto</div>
        </div>
      </div>

      <div style={{ padding: '.85rem 1.1rem', borderBottom: wrong.length ? '1px solid var(--border)' : 'none', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem .9rem' }}>
        {[...types.entries()].map(([type, t]) => {
          const tp = Math.round((t.right / t.total) * 100)
          return (
            <div key={type}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink3)', marginBottom: 2 }}>
                <span>{type}</span>
                <span>{t.right}/{t.total}</span>
              </div>
              <div style={{ height: 4, background: 'var(--border)', borderRadius: 2 }}>
                <div style={{ height: 4, borderRadius: 2, width: `${tp}%`, background: tp >= 80 ? 'var(--green)' : tp >= 60 ? '#e8973e' : 'var(--red)' }} />
              </div>
            </div>
          )
        })}
      </div>

      {wrong.length > 0 && (
        <div style={{ padding: '.75rem 1.1rem 1rem' }}>
          <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--ink3)', marginBottom: '.5rem' }}>
            Erros
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
            {visible.map((a, i) => (
              <div key={i} style={{ background: 'var(--cream)', border: '1px solid var(--border)', borderRadius: 9, padding: '.6rem .8rem' }}>
                <div style={{ fontSize: 10.5, color: 'var(--ink3)', marginBottom: '.25rem', textTransform: 'uppercase', letterSpacing: '.05em' }}>
                  {unitTitle(a.moduleId, a.unitIndex)}
                </div>
                <div style={{ fontSize: 13, marginBottom: '.3rem', lineHeight: 1.4 }}>{a.question}</div>
                <div style={{ display: 'flex', gap: '.75rem', flexWrap: 'wrap', fontSize: 12.5 }}>
                  <span style={{ color: 'var(--red)' }}>✗ {a.answer || <em style={{ color: 'var(--ink3)' }}>em branco</em>}</span>
                  <span style={{ color: 'var(--ok-ink)' }}>✓ {a.expected}</span>
                </div>
              </div>
            ))}
          </div>
          {wrong.length > 8 && (
            <button
              onClick={() => setShowAll(v => !v)}
              style={{ marginTop: '.6rem', width: '100%', padding: '.5rem', borderRadius: 8, border: '1px dashed var(--border)', background: 'var(--paper)', color: 'var(--ink2)', fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}
            >
              {showAll ? 'Mostrar menos' : `Ver todos os ${wrong.length} erros`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
