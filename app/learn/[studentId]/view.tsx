'use client'

import { useEffect, useState } from 'react'
import { levelTone } from '@/lib/levels'
import { Icon } from '@/components/Icon'
import { ConviteAssinatura } from '@/components/ConviteAssinatura'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { AccentPicker } from '@/components/AccentPicker'
import { NavInferior } from '@/components/NavInferior'
import { TrilhasHome } from '@/components/TrilhasHome'
import type { ModuleSummary } from '@/lib/curriculum-index'
import { uiStrings, type UiStrings } from '@/lib/ui-strings'

type StudentData = {
  id: string
  name: string
  email?: string | null
  course?: string | null
  accent?: string | null
  plan?: string | null
  planStatus?: string | null
  renewsAt?: string | null
  testResult?: {
    level: string
    levelName: string
    course: string
    pct: number
    totalScore: number
  }
  lessons: { moduleId: string; unitIndex: number }[]
}

type Attempt = {
  moduleId: string
  unitIndex: number
  exerciseType: string
  question: string
  answer: string
  expected: string
  correct: boolean
  answeredAt: string
}


export function LearnView({ ptModules, enModules }: { ptModules: ModuleSummary[]; enModules: ModuleSummary[] }) {
  const { studentId } = useParams<{ studentId: string }>()
  const [student, setStudent] = useState<StudentData | null>(null)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [dueCount, setDueCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  // "not found" and "could not load" must not look the same: for a student whose
  // only credential is this link, a network hiccup reading as "you do not exist"
  // is alarming and wrong.
  const [loadFailed, setLoadFailed] = useState(false)
  // Qual trilha a barra de baixo abre. Lida aqui também porque a barra fica
  // fora do componente das trilhas.
  const [trilhaAtiva, setTrilhaAtiva] = useState('geral')

  useEffect(() => {
    try { setTrilhaAtiva(localStorage.getItem('lk_trilha') || 'geral') } catch { /* janela anônima */ }
  }, [])

  useEffect(() => {
    fetch(`/api/students/${studentId}`)
      .then(async r => {
        if (r.status === 404) return { student: null }
        if (!r.ok) throw new Error(String(r.status))
        return r.json()
      })
      .then(data => { setStudent(data.student); setLoading(false) })
      .catch(() => { setLoadFailed(true); setLoading(false) })

    fetch(`/api/student/attempts?studentId=${encodeURIComponent(studentId)}`)
      .then(r => r.json())
      .then(data => setAttempts(data.attempts ?? []))
      .catch(() => {})

    fetch(`/api/student/reviews?studentId=${encodeURIComponent(studentId)}`)
      .then(r => r.json())
      .then(data => setDueCount(data.dueCount ?? 0))
      .catch(() => {})
  }, [studentId])

  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)' }}>
      <div style={{ fontSize: 14, color: 'var(--ink3)' }}>{uiStrings('en-US').loading}</div>
    </div>
  )
  if (loadFailed) {
    const tf = uiStrings('en-US')
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)', padding: '2rem' }}>
        <div style={{ textAlign: 'center', maxWidth: 360 }}>
          <div style={{ fontSize: 32, marginBottom: '.75rem' }}>📡</div>
          <div style={{ fontSize: 14, color: 'var(--ink2)', lineHeight: 1.6, marginBottom: '1rem' }}>{tf.couldNotLoad}</div>
          <button
            onClick={() => window.location.reload()}
            style={{ padding: '.7rem 1.4rem', borderRadius: 10, border: 'none', background: 'var(--panel)', color: 'var(--on-panel)', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}
          >
            {tf.tryAgain}
          </button>
        </div>
      </div>
    )
  }

  if (!student) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)' }}>
      <div style={{ fontSize: 14, color: 'var(--ink3)' }}>{uiStrings('en-US').studentNotFound}</div>
    </div>
  )

  const isEN = (student.course ?? student.testResult?.course) === 'en'
  const modules = isEN ? enModules : ptModules
  // The chrome follows the learner's own language: the opposite of the course.
  const t = uiStrings(isEN ? 'en-US' : 'pt-BR')
  const completedSet = new Set(student.lessons.map(l => `${l.moduleId}-${l.unitIndex}`))
  const lvlColor = student.testResult ? (levelTone(student.testResult.level).ink) : 'var(--ink)'

  const totalUnits = modules.reduce((s, m) => s + m.units.length, 0)
  const totalDone = student.lessons.length
  const overallPct = totalUnits > 0 ? Math.round((totalDone / totalUnits) * 100) : 0

  return (
    <div style={{ minHeight: '100vh', background: 'var(--cream)' }}>
      {/* Header */}
      <div style={{ background: 'var(--panel)', color: 'var(--on-panel)', padding: '2rem 1.5rem 1.75rem' }}>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,.4)', marginBottom: '.35rem', textTransform: 'uppercase', letterSpacing: '.07em' }}>
          {isEN ? '🇺🇸' : '🇧🇷'} {t.courseLabel} · LinguaKit
        </div>
        {/* Os botões desceram para uma linha só deles. Com "Dúvidas" ao lado
            de "Minha conta", os dois espremiam a saudação e "Olá, Marcos"
            quebrava em duas linhas no celular. */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.6rem' }}>
          <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 26, fontWeight: 700, marginBottom: '.5rem' }}>
            {t.hello}, {student.name} 👋
          </h1>
          {/* Um botão só, e não dois: sair mora dentro da Conta, que é onde
              também se cria a conta, se vê o plano e se recupera um pagamento
              que não caiu. Quem chegou por link compartilhado vê o mesmo
              botão — para essa pessoa, ele é o convite para ter uma conta. */}
          <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
            {/* Perguntar tem que estar à mão no momento em que a dúvida
                aparece, que é estudando — não escondido num menu. */}
            <Link
              href={`/learn/${studentId}/duvidas`}
              style={{ display: 'inline-flex', alignItems: 'center', minHeight: 36, padding: '.35rem .75rem', borderRadius: 8, border: '1px solid rgba(255,255,255,.25)', color: 'rgba(255,255,255,.7)', fontSize: 12.5, fontWeight: 600, textDecoration: 'none' }}
            >
              Dúvidas
            </Link>
            <Link
              href={`/learn/${studentId}/conta`}
              style={{ display: 'inline-flex', alignItems: 'center', minHeight: 36, padding: '.35rem .75rem', borderRadius: 8, border: '1px solid rgba(255,255,255,.25)', color: 'rgba(255,255,255,.7)', fontSize: 12.5, fontWeight: 600, textDecoration: 'none' }}
            >
              {t.myAccount}
            </Link>
          </div>
        </div>
        {student.testResult && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 18, fontWeight: 700, color: lvlColor, background: 'rgba(255,255,255,.12)', borderRadius: 8, padding: '.15rem .65rem' }}>
              {student.testResult.level}
            </span>
            <span style={{ fontSize: 13, color: 'rgba(255,255,255,.55)' }}>
              {student.testResult.levelName} · {student.testResult.totalScore}/30 ({student.testResult.pct}%)
            </span>
          </div>
        )}
        {/* Overall progress */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(255,255,255,.4)', marginBottom: '.3rem' }}>
            <span>{t.overallProgress}</span>
            <span>{totalDone}/{totalUnits} units · {overallPct}%</span>
          </div>
          <div style={{ height: 5, background: 'rgba(255,255,255,.15)', borderRadius: 3 }}>
            <div style={{ height: 5, borderRadius: 3, background: 'rgba(255,255,255,.7)', width: `${overallPct}%`, transition: 'width .6s' }} />
          </div>
        </div>
      </div>

      {/* As trilhas, só no curso de inglês: é lá que elas existem. */}
      {isEN && (
        <TrilhasHome studentId={studentId} niveis={modules} lessons={student.lessons} t={t} />
      )}

      {/* O convite para assinar vem LOGO DEPOIS das trilhas, e não no rodapé:
          é olhando as trilhas que a pessoa entende o que está fechado. Antes
          daqui, /assinar só existia dentro de "Minha conta" e atrás de um
          cadeado — ou seja, quem estava gostando do curso nunca via a porta.
          Quem já assinou recebe uma linha discreta no lugar do anúncio. */}
      {isEN && student && (
        <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 620, margin: '0 auto' }}>
          <ConviteAssinatura
            studentId={studentId}
            aluno={{ plan: student.plan, planStatus: student.planStatus, renewsAt: student.renewsAt }}
          />
        </div>
      )}

      {/* Quem não tem conta ainda: o convite para criar uma, com o link como
          saída de emergência enquanto ela não existe. */}
      {student && !student.email && <SaveLinkNote studentId={studentId} t={t} />}

      {/* Review queue */}
      {dueCount !== null && (
        <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 620, margin: '0 auto' }}>
          {dueCount > 0 ? (
            <Link href={`/learn/${studentId}/revisar`} style={{ textDecoration: 'none', color: 'inherit' }}>
              <div style={{ background: 'var(--panel)', color: 'var(--on-panel)', borderRadius: 14, padding: '1.1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ flexShrink: 0, color: 'var(--ink2)' }}><Icon name="repeat" size={26} /></div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 17, fontWeight: 700 }}>{t.review}</div>
                  <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.6)', marginTop: 1 }}>{t.reviewDue(dueCount)}</div>
                </div>
                <span style={{ flexShrink: 0, background: 'rgba(255,255,255,.12)', border: '1px solid rgba(255,255,255,.25)', borderRadius: 9, padding: '.5rem .9rem', fontSize: 13, fontWeight: 600 }}>
                  {t.reviewStart} →
                </span>
              </div>
            </Link>
          ) : (
            <div style={{ background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: 14, padding: '1rem 1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 13.5, fontWeight: 600, marginBottom: '.2rem' }}><Icon name="repeat" size={15} /> {t.reviewNothingDue}</div>
              <div style={{ fontSize: 12.5, color: 'var(--ink3)', lineHeight: 1.5 }}>{t.reviewNothingDueHint}</div>
            </div>
          )}
        </div>
      )}

      {/* Your mistakes */}
      <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 620, margin: '0 auto' }}>
        <MyMistakes attempts={attempts} modules={modules} t={t} />
      </div>

      {/* Word of the day */}
      <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 620, margin: '0 auto' }}>
        <Link
          href={`/learn/${studentId}/palavra`}
          style={{ display: 'flex', alignItems: 'center', gap: '.85rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '1rem 1.25rem', textDecoration: 'none', color: 'inherit' }}
        >
          <div style={{ display: 'flex', gap: 3, flexShrink: 0 }} aria-hidden>
            {['ok', 'note', 'plain'].map((kind, i) => (
              <span
                key={i}
                style={{
                  width: 16, height: 20, borderRadius: 3,
                  background: kind === 'ok' ? 'var(--ok-bg)' : kind === 'note' ? 'var(--note-bg)' : 'var(--paper)',
                  border: `1px solid ${kind === 'ok' ? 'var(--ok-border)' : kind === 'note' ? 'var(--note-border)' : 'var(--border)'}`,
                }}
              />
            ))}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700 }}>{t.wordTitle}</div>
            <div style={{ fontSize: 12, color: 'var(--ink3)', lineHeight: 1.4 }}>{t.wordSub}</div>
          </div>
          <div style={{ fontSize: 20, color: 'var(--ink3)', flexShrink: 0 }}>›</div>
        </Link>
      </div>

      {/* Course accent */}
      {student && (
        <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 620, margin: '0 auto' }}>
          <AccentPicker
            studentId={studentId}
            course={student.course ?? student.testResult?.course}
            current={student.accent}
            t={t}
          />
        </div>
      )}

      {/* Module list */}
      <div className="lk-escada" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '.75rem', maxWidth: 620, margin: '0 auto' }}>
        <div style={{ fontSize: 12, color: 'var(--ink3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em' }}>
          {t.modules}
        </div>
        {/* A lista chega em escada e cada cartão responde ao dedo: a classe
            fica no cartão, e não no link, senão quem levanta é uma caixa
            invisível em volta dele. */}
        {modules.map(mod => {
          const done = mod.units.filter((_, i) => completedSet.has(`${mod.id}-${i}`)).length
          const pct = Math.round((done / mod.units.length) * 100)
          return (
            <Link key={mod.id} href={`/learn/${studentId}/module/${mod.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="lk-cartao" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ width: 44, height: 44, borderRadius: 10, background: levelTone(mod.id).bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 16, fontWeight: 700, color: levelTone(mod.id).ink, flexShrink: 0 }}>
                  {mod.label}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: '.4rem' }}>{mod.emoji} {mod.name}</div>
                  {/* One dot per unit rather than a bar: the same number, but you
                      can see how far the module goes and exactly where you are
                      in it. */}
                  <div style={{ display: 'flex', gap: 3, marginBottom: '.3rem', flexWrap: 'wrap' }}>
                    {mod.units.map((_, i) => (
                      <span
                        key={i}
                        style={{
                          width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
                          background: completedSet.has(`${mod.id}-${i}`) ? levelTone(mod.id).bar : 'var(--border)',
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--ink3)' }}>{done}/{mod.units.length} units · {pct}%</div>
                </div>
                <div style={{ fontSize: 20, color: 'var(--ink3)', flexShrink: 0 }}>›</div>
              </div>
            </Link>
          )
        })}
      </div>

      {/* A barra de baixo existe onde há trilha para onde ir. */}
      {isEN && <NavInferior studentId={studentId} trilha={trilhaAtiva} t={t} />}
    </div>
  )
}

function MyMistakes({ attempts, modules, t }: {
  attempts: Attempt[]
  modules: ModuleSummary[]
  t: UiStrings
}) {
  const [showAll, setShowAll] = useState(false)

  if (attempts.length === 0) {
    return (
      <div style={{ background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: 14, padding: '1.25rem', textAlign: 'center' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: '.3rem' }}>{t.noMistakesYet}</div>
        <div style={{ fontSize: 12.5, color: 'var(--ink3)', lineHeight: 1.5 }}>{t.noMistakesHint}</div>
      </div>
    )
  }

  const wrong = attempts.filter(a => !a.correct)
  const pct = Math.round(((attempts.length - wrong.length) / attempts.length) * 100)
  const accuracyColor = pct >= 80 ? 'var(--green)' : pct >= 60 ? 'var(--note-ink)' : 'var(--red)'

  const unitTitle = (moduleId: string, unitIndex: number) => {
    const mod = modules.find(m => m.id === moduleId)
    const unit = mod?.units[unitIndex]
    return unit ? `${mod!.label} · ${unit.title}` : moduleId.toUpperCase()
  }

  const visible = showAll ? wrong : wrong.slice(0, 5)

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>
      <div style={{ padding: '1rem 1.25rem', borderBottom: wrong.length ? '1px solid var(--border)' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
        <div>
          <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: '.45rem' }}><Icon name="target" size={17} /> {t.yourMistakes}</div>
          <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 2 }}>
            {t.answeredCount(attempts.length)} · {t.mistakeCount(wrong.length)}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 24, fontWeight: 700, color: accuracyColor }}>{pct}%</div>
          <div style={{ fontSize: 11, color: 'var(--ink3)' }}>{t.accuracy}</div>
        </div>
      </div>

      {wrong.length > 0 && (
        <div style={{ padding: '.85rem 1.25rem 1.1rem', display: 'flex', flexDirection: 'column', gap: '.55rem' }}>
          {visible.map((a, i) => (
            <div key={i} style={{ background: 'var(--cream)', border: '1px solid var(--border)', borderRadius: 10, padding: '.7rem .85rem' }}>
              <div style={{ fontSize: 10.5, color: 'var(--ink3)', marginBottom: '.3rem', textTransform: 'uppercase', letterSpacing: '.05em' }}>
                {unitTitle(a.moduleId, a.unitIndex)}
              </div>
              <div style={{ fontSize: 13.5, marginBottom: '.4rem', lineHeight: 1.45 }}>{a.question}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '.15rem', fontSize: 12.5 }}>
                <span style={{ color: 'var(--red)' }}>
                  {t.youAnswered}: {a.answer || <em style={{ color: 'var(--ink3)' }}>{t.blank}</em>}
                </span>
                <span style={{ color: 'var(--ok-ink)', fontWeight: 600 }}>{t.correctAnswer}: {a.expected}</span>
              </div>
            </div>
          ))}
          {wrong.length > 5 && (
            <button
              onClick={() => setShowAll(v => !v)}
              style={{ marginTop: '.1rem', width: '100%', minHeight: 44, padding: '.6rem', borderRadius: 9, border: '1px dashed var(--border)', background: 'var(--paper)', color: 'var(--ink2)', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}
            >
              {showAll ? t.showLess : t.seeAll(wrong.length)}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * A student created by the placement test has no password: this URL is their
 * only way back. Students who signed up can log in at /entrar, so they do not
 * see this.
 */
/**
 * O convite para ter uma conta, para quem entrou pelo teste de nível.
 *
 * Antes isto era só "salve este link". Funcionava enquanto o curso era todo
 * de graça: perder o link custava o progresso. Com plano pago custa dinheiro,
 * porque a Kiwify avisa a compra pelo e-mail e um aluno sem e-mail não pode
 * ser encontrado. Então a conta virou o pedido principal, e copiar o link
 * ficou como saída de emergência enquanto ela não existe.
 */
function SaveLinkNote({ studentId, t }: { studentId: string; t: UiStrings }) {
  const [copied, setCopied] = useState(false)
  const [url, setUrl] = useState('')

  useEffect(() => { setUrl(`${window.location.origin}/learn/${studentId}`) }, [studentId])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt(t.copyLink, url)
    }
  }

  return (
    <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 620, margin: '0 auto' }}>
      <div style={{ background: 'var(--gold-light)', border: '1px solid #e8d48a', borderRadius: 12, padding: '.95rem 1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 13.5, fontWeight: 700, color: 'var(--note-ink)', marginBottom: '.2rem' }}>
          <Icon name="key" size={14} /> {t.createAccount}
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--note-ink)', lineHeight: 1.55 }}>{t.createAccountHint}</div>
        <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginTop: '.75rem' }}>
          <Link
            href={`/learn/${studentId}/conta`}
            style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '.55rem 1rem', borderRadius: 999, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 13.5, fontWeight: 700, textDecoration: 'none' }}
          >
            {t.createAccount}
          </Link>
          <button
            onClick={copy}
            style={{ minHeight: 44, padding: '.55rem .9rem', borderRadius: 999, border: '1px solid #e8d48a', background: 'var(--surface)', color: 'var(--ink2)', fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem' }}>
              {copied ? '✓' : <Icon name="copy" size={14} />} {copied ? t.linkCopied : t.copyLink}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
