'use client'

import { useEffect, useState } from 'react'
import type { LinhaDeOrigem } from '@/lib/atribuicao'
import { levelTone } from '@/lib/levels'
import Link from 'next/link'
import { activityColor, lastActive } from '@/lib/last-active'

type SkillScore = { correct: number; pct: number }

/** Um aviso da Kiwify que não achou aluno nenhum com aquele e-mail. */
type PagamentoOrfao = {
  id: string
  email: string
  plan: string
  status: string
  event: string
  createdAt: string
}

type Student = {
  id: string
  name: string
  email?: string | null
  course?: string | null
  newsletter?: boolean
  newsletterAt?: string | null
  hasAccount?: boolean
  lastActiveAt?: string | null
  createdAt: string
  testResult?: {
    level: string
    levelName: string
    totalScore: number
    pct: number
    skills: Record<string, SkillScore>
    weaknesses: string[]
    strengths: string[]
    recommendation: string
    course?: string
    createdAt: string
  }
}


const SKILL_LABELS: Record<string, string> = {
  vocab: 'Vocabulary', grammar: 'Grammar', reading: 'Reading',
  listening: 'Comprehension', writing: 'Language Use',
}

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [copied, setCopied] = useState(false)
  const [orfaos, setOrfaos] = useState<PagamentoOrfao[]>([])
  const [origens, setOrigens] = useState<LinhaDeOrigem[]>([])

  const subscribers = students.filter(s => s.newsletter && s.email)

  async function copySubscribers() {
    const list = subscribers.map(s => s.email).join(', ')
    try {
      await navigator.clipboard.writeText(list)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copie os e-mails:', list)
    }
  }

  async function fetchStudents(showSpinner = false) {
    if (showSpinner) setRefreshing(true)
    try {
      const r = await fetch('/api/results')
      const data = await r.json()
      setStudents(data.students ?? [])
      setLastUpdated(new Date())
      setError('')
    } catch {
      setError('Could not load students.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    fetchStudents()
    const interval = setInterval(() => fetchStudents(), 30_000)
    return () => clearInterval(interval)
  }, [])

  // Pagamentos que chegaram e não acharam ninguém. É o pior caso do produto
  // — alguém paga com outro e-mail, não recebe nada e não reclama —, e sem
  // esta lista ele seria invisível.
  // De onde vieram, e quantos pagaram. É a única leitura que decide onde pôr
  // o próximo real de anúncio.
  useEffect(() => {
    fetch('/api/origens')
      .then(r => r.ok ? r.json() : { linhas: [] })
      .then(d => setOrigens(d.linhas ?? []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetch('/api/pagamentos')
      .then(r => (r.ok ? r.json() : { avisos: [] }))
      .then(d => setOrfaos(d.avisos ?? []))
      .catch(() => {})
  }, [])

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
      {/* Header */}
      <div style={{ background: 'var(--panel)', color: 'var(--on-panel)', padding: '2rem 1.5rem 1.5rem' }}>
        <Link href="/painel" style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 13, color: 'rgba(255,255,255,.5)', textDecoration: 'none', marginBottom: '1rem', width: 'fit-content' }}>
          ← Home
        </Link>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 26, fontWeight: 600, marginBottom: '.3rem' }}>👥 Students</h1>
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,.5)' }}>
              {students.length} student{students.length !== 1 ? 's' : ''} · placement test results
              {lastUpdated && <span> · updated {lastUpdated.toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>}
            </p>
          </div>
          <button
            onClick={() => fetchStudents(true)}
            disabled={refreshing}
            style={{ marginTop: '.25rem', padding: '.4rem .85rem', border: '1px solid rgba(255,255,255,.25)', borderRadius: 8, background: 'rgba(255,255,255,.1)', color: 'var(--on-panel)', fontSize: 13, cursor: refreshing ? 'default' : 'pointer', fontFamily: 'inherit', opacity: refreshing ? 0.6 : 1 }}
          >
            {refreshing ? '⏳' : '↺'} Refresh
          </button>
        </div>
      </div>

      {/* Share test links */}
      <div style={{ background: 'var(--gold-light)', borderBottom: '1px solid #e8d48a', padding: '.75rem 1.5rem', display: 'flex', alignItems: 'center', gap: '.75rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: 'var(--note-ink)', flex: 1 }}>Share the placement test:</span>
        <a
          href="/test"
          target="_blank"
          style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', textDecoration: 'none', padding: '.35rem .75rem', background: 'var(--surface)', border: '1px solid #e8d48a', borderRadius: 8 }}
        >
          🇧🇷 Português →
        </a>
        <a
          href="/test?lang=en"
          target="_blank"
          style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', textDecoration: 'none', padding: '.35rem .75rem', background: 'var(--surface)', border: '1px solid #e8d48a', borderRadius: 8 }}
        >
          🇺🇸 English →
        </a>
      </div>

      {/* Signup link + newsletter list */}
      <div style={{ background: '#eef4fb', borderBottom: '1px solid #cfe0f2', padding: '.75rem 1.5rem', display: 'flex', alignItems: 'center', gap: '.75rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: '#1a5c9e', flex: 1 }}>
          Cadastro de aluno · <strong>{subscribers.length}</strong> {subscribers.length === 1 ? 'inscrito' : 'inscritos'} na newsletter
        </span>
        <a
          href="/cadastro"
          target="_blank"
          style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', textDecoration: 'none', padding: '.35rem .75rem', background: 'var(--surface)', border: '1px solid #cfe0f2', borderRadius: 8 }}
        >
          🔗 Link do cadastro →
        </a>
        <button
          onClick={copySubscribers}
          disabled={subscribers.length === 0}
          style={{ fontSize: 13, fontWeight: 600, color: subscribers.length ? 'var(--ink)' : 'var(--ink3)', padding: '.35rem .75rem', background: 'var(--surface)', border: '1px solid #cfe0f2', borderRadius: 8, fontFamily: 'inherit', cursor: subscribers.length ? 'pointer' : 'default' }}
        >
          {copied ? '✓ Copiado' : '✉️ Copiar e-mails'}
        </button>
      </div>

      {/* Pagamento que não achou dono: quem comprou com um e-mail e tem conta
          com outro. Fica aqui até alguém ligar as duas pontas à mão. */}
      {orfaos.length > 0 && (
        <div style={{ background: 'var(--gold-light)', borderBottom: '1px solid #e8d48a', padding: '.75rem 1.5rem' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--note-ink)', marginBottom: '.3rem' }}>
            {orfaos.length} {orfaos.length === 1 ? 'pagamento sem conta' : 'pagamentos sem conta'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--note-ink)', lineHeight: 1.5, marginBottom: '.5rem' }}>
            Alguém pagou com um e-mail que não tem conta aqui. Quando essa pessoa
            se cadastrar com o mesmo e-mail, o plano entra sozinho. Se ela usou
            outro e-mail na conta, é preciso acertar à mão.
          </div>
          <div style={{ display: 'grid', gap: '.3rem' }}>
            {orfaos.map(o => (
              <div key={o.id} style={{ fontSize: 12.5, color: 'var(--ink2)', background: 'var(--surface)', border: '1px solid #e8d48a', borderRadius: 8, padding: '.4rem .6rem', display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
                <strong style={{ color: 'var(--ink)' }}>{o.email}</strong>
                <span>{o.plan} · {o.status}</span>
                <span style={{ color: 'var(--ink3)' }}>{o.event}</span>
                <span style={{ color: 'var(--ink3)', marginLeft: 'auto' }}>
                  {new Date(o.createdAt).toLocaleDateString('pt-BR')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* De onde vieram.

          Assinantes vem ANTES de cadastros de propósito: cadastro grátis é
          barato e engana — uma campanha traz trezentas pessoas que nunca
          abrem o curso e outra traz trinta das quais cinco assinam. E a
          porcentagem anda sempre ao lado do número bruto, porque 1 de 1 é
          100% e não quer dizer nada. */}
      {origens.length > 0 && (
        <div style={{ maxWidth: 720, margin: '0 auto', padding: '1.5rem 1.5rem 0' }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' }}>
            <div style={{ padding: '.9rem 1.1rem', borderBottom: '1px solid var(--border)' }}>
              <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 16, fontWeight: 700 }}>
                De onde vieram
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 1 }}>
                Contado no nosso banco, não no painel de anúncio — bloqueador de
                anúncio não derruba isto.
              </div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ color: 'var(--ink3)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.06em' }}>
                    <th style={{ textAlign: 'left', padding: '.5rem 1.1rem' }}>Origem</th>
                    <th style={{ textAlign: 'right', padding: '.5rem .6rem', whiteSpace: 'nowrap' }}>Assinantes</th>
                    <th style={{ textAlign: 'right', padding: '.5rem .6rem' }}>Cadastros</th>
                    <th style={{ textAlign: 'right', padding: '.5rem 1.1rem' }}>%</th>
                  </tr>
                </thead>
                <tbody>
                  {origens.map(l => (
                    <tr key={`${l.origem}-${l.campanha}-${l.conteudo}`} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={{ padding: '.55rem 1.1rem', color: l.origem ? 'var(--ink)' : 'var(--ink3)' }}>{l.rotulo}</td>
                      <td style={{ padding: '.55rem .6rem', textAlign: 'right', fontWeight: 700, color: l.assinantes > 0 ? 'var(--ok-ink)' : 'var(--ink3)' }}>{l.assinantes}</td>
                      <td style={{ padding: '.55rem .6rem', textAlign: 'right', color: 'var(--ink2)' }}>{l.cadastros}</td>
                      <td style={{ padding: '.55rem 1.1rem', textAlign: 'right', color: 'var(--ink3)' }}>{l.conversao}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div style={{ maxWidth: 720, margin: '0 auto', padding: '1.5rem' }}>
        {loading && <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--ink3)', fontSize: 14 }}>Loading...</div>}
        {error && <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--red)', fontSize: 14 }}>{error}</div>}
        {!loading && students.length === 0 && (
          <div style={{ padding: '3rem', textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: '1rem' }}>📋</div>
            <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 18, fontWeight: 600, marginBottom: '.5rem' }}>No students yet</div>
            <div style={{ fontSize: 14, color: 'var(--ink3)', lineHeight: 1.6 }}>Share the placement test link with your first student.<br />Results will appear here automatically.</div>
          </div>
        )}
        {students.map(s => <StudentCard key={s.id} student={s} onDelete={id => setStudents(prev => prev.filter(x => x.id !== id))} />)}
      </div>
    </div>
  )
}

function StudentCard({ student: s, onDelete }: { student: Student; onDelete: (id: string) => void }) {
  const r = s.testResult
  const course = s.course ?? r?.course ?? null
  const levelColor = r ? (levelTone(r.level).ink) : 'var(--ink3)'
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [confirmingReset, setConfirmingReset] = useState(false)
  const [tempPassword, setTempPassword] = useState('')
  const [resetError, setResetError] = useState('')
  const [copiedPassword, setCopiedPassword] = useState(false)

  async function handleReset() {
    setResetting(true)
    setResetError('')
    try {
      const res = await fetch(`/api/students/${s.id}/reset-password`, { method: 'POST' })
      const data = await res.json()
      if (res.ok) setTempPassword(data.password)
      else setResetError(data.error ?? 'Não foi possível resetar.')
    } catch {
      setResetError('Falha de rede.')
    } finally {
      setResetting(false)
      setConfirmingReset(false)
    }
  }

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(tempPassword)
      setCopiedPassword(true)
      setTimeout(() => setCopiedPassword(false), 2000)
    } catch {
      window.prompt('Copie a senha:', tempPassword)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      const res = await fetch(`/api/students/${s.id}`, { method: 'DELETE' })
      if (res.ok) onDelete(s.id)
    } finally {
      setDeleting(false)
      setConfirming(false)
    }
  }

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, marginBottom: '.75rem', overflow: 'hidden' }}>
      {/* Card header */}
      <div style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
        {/* O par bg/ink de lib/levels, que é desenhado para ser chip nos
            dois temas. Antes era a cor do NÍVEL como fundo com creme por
            cima: no tema escuro a cor do nível é clara, e a inicial do aluno
            ficava clara sobre claro. Sem resultado de teste, o fundo é
            --border, onde creme também não lê. */}
        <div style={{ width: 40, height: 40, borderRadius: '50%', background: r ? levelTone(r.level).bg : 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 14, fontWeight: 700, color: r ? levelTone(r.level).ink : 'var(--ink2)', flexShrink: 0 }}>
          {s.name.charAt(0).toUpperCase()}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{s.name}</span>
            {course && (
              <span style={{ fontSize: 11, padding: '.15rem .45rem', borderRadius: 5, background: course === 'en' ? '#fff3e8' : '#e8f1fb', color: course === 'en' ? '#9a4f0a' : '#1a5c9e', fontWeight: 600 }}>
                {course === 'en' ? '🇺🇸 EN' : '🇧🇷 PT'}
              </span>
            )}
            {s.newsletter && (
              <span title={s.newsletterAt ? `Aceitou em ${new Date(s.newsletterAt).toLocaleDateString('pt-BR')}` : undefined} style={{ fontSize: 11, padding: '.15rem .45rem', borderRadius: 5, background: 'var(--ok-bg)', color: 'var(--ok-ink)', fontWeight: 600 }}>
                ✉️ newsletter
              </span>
            )}
            {s.hasAccount && (
              <span style={{ fontSize: 11, padding: '.15rem .45rem', borderRadius: 5, background: 'var(--paper)', color: 'var(--ink3)', fontWeight: 600 }}>
                🔑 conta
              </span>
            )}
            {(() => {
              const a = lastActive(s.lastActiveAt)
              const c = activityColor(a.days)
              return (
                <span
                  title={s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString('pt-BR') : undefined}
                  style={{ fontSize: 11, padding: '.15rem .45rem', borderRadius: 5, background: c.bg, color: c.fg, fontWeight: 600 }}
                >
                  🕐 {a.label}
                </span>
              )
            })()}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink3)' }}>
            {r ? `${r.level} · ${r.levelName}` : 'No test result yet'} · joined {new Date(s.createdAt).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
          {s.email && <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 1 }}>{s.email}</div>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '.35rem' }}>
          {r && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 22, fontWeight: 700, color: levelColor }}>{r.level}</div>
              <div style={{ fontSize: 12, color: 'var(--ink3)' }}>{r.totalScore}/30 · {r.pct}%</div>
            </div>
          )}
          {confirming ? (
            <div style={{ display: 'flex', gap: '.3rem' }}>
              <button onClick={() => setConfirming(false)} style={{ fontSize: 11, padding: '.2rem .5rem', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--paper)', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--ink3)' }}>
                Cancelar
              </button>
              <button onClick={handleDelete} disabled={deleting} style={{ fontSize: 11, padding: '.2rem .5rem', borderRadius: 5, border: 'none', background: 'var(--red)', color: 'var(--on-red)', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
                {deleting ? '...' : 'Confirmar'}
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '.3rem' }}>
              {s.hasAccount && (
                confirmingReset ? (
                  <>
                    <button onClick={() => setConfirmingReset(false)} style={{ fontSize: 11, padding: '.2rem .5rem', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--paper)', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--ink3)' }}>
                      Cancelar
                    </button>
                    <button onClick={handleReset} disabled={resetting} style={{ fontSize: 11, padding: '.2rem .5rem', borderRadius: 5, border: 'none', background: 'var(--panel)', color: 'var(--on-panel)', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
                      {resetting ? '...' : 'Gerar senha'}
                    </button>
                  </>
                ) : (
                  <button onClick={() => { setConfirmingReset(true); setTempPassword(''); setResetError('') }} style={{ fontSize: 11, padding: '.2rem .5rem', borderRadius: 5, border: '1px solid var(--border)', background: 'none', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--ink3)' }}>
                    🔑 Resetar senha
                  </button>
                )
              )}
              <button onClick={() => setConfirming(true)} style={{ fontSize: 11, padding: '.2rem .5rem', borderRadius: 5, border: '1px solid var(--border)', background: 'none', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--ink3)' }}>
                🗑 Excluir
              </button>
            </div>
          )}
        </div>
      </div>

      {resetError && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '.6rem 1.25rem', background: 'var(--bad-bg)', fontSize: 12.5, color: 'var(--red)' }}>
          {resetError}
        </div>
      )}

      {tempPassword && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '.85rem 1.25rem', background: '#eef4fb' }}>
          <div style={{ fontSize: 12, color: '#1a5c9e', marginBottom: '.5rem', lineHeight: 1.5 }}>
            Senha temporária de <strong>{s.name}</strong>. Ela aparece <strong>uma única vez</strong> — copie e envie ao aluno agora.
          </div>
          <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <code style={{ fontSize: 15, fontWeight: 700, letterSpacing: '.5px', background: 'var(--surface)', border: '1px solid #cfe0f2', borderRadius: 8, padding: '.4rem .7rem', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
              {tempPassword}
            </code>
            <button onClick={copyPassword} style={{ fontSize: 12, fontWeight: 600, padding: '.4rem .7rem', borderRadius: 8, border: '1px solid #cfe0f2', background: 'var(--surface)', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--ink)' }}>
              {copiedPassword ? '✓ Copiada' : '📋 Copiar'}
            </button>
            <button onClick={() => setTempPassword('')} style={{ fontSize: 12, padding: '.4rem .7rem', borderRadius: 8, border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--ink3)' }}>
              Ocultar
            </button>
          </div>
        </div>
      )}

      {r && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '.85rem 1.25rem', background: 'var(--cream)' }}>
          {/* Skill bars */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.4rem .75rem', marginBottom: '.75rem' }}>
            {Object.entries(r.skills).map(([key, val]) => (
              <div key={key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink3)', marginBottom: 2 }}>
                  <span>{SKILL_LABELS[key] ?? key}</span>
                  <span>{val.pct}%</span>
                </div>
                <div style={{ height: 4, background: 'var(--border)', borderRadius: 2 }}>
                  <div style={{ height: 4, borderRadius: 2, background: val.pct >= 60 ? 'var(--green)' : val.pct >= 40 ? 'var(--gold)' : 'var(--red)', width: `${val.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Weaknesses & recommendation */}
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '.65rem' }}>
            {r.weaknesses.slice(0, 3).map(w => (
              <span key={w} style={{ fontSize: 11, padding: '.2rem .5rem', borderRadius: 5, background: 'var(--red-light)', color: 'var(--red)', fontWeight: 500 }}>
                ↓ {SKILL_LABELS[w] ?? w}
              </span>
            ))}
            <span style={{ fontSize: 11, padding: '.2rem .5rem', borderRadius: 5, background: 'var(--gold-light)', color: 'var(--note-ink)', fontWeight: 500 }}>
              🎯 {r.recommendation.replace('Module', 'Mod.')}
            </span>
          </div>
          {/* Actions */}
          <div style={{ display: 'flex', gap: '.5rem' }}>
            <Link href={`/students/${s.id}`} style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', textDecoration: 'none', padding: '.3rem .7rem', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
              📊 Ver progresso
            </Link>
            <Link href={`/learn/${s.id}`} target="_blank" style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink3)', textDecoration: 'none', padding: '.3rem .7rem', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
              🔗 Link do curso
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
