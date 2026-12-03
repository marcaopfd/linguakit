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
import { CartaoRetomar, GradeDeAtalhos } from '@/components/PainelAtalhos'
import { atalhosDoAluno, chaveDaUnidade, proximaUnidade } from '@/lib/atalhos'
import type { ModuleSummary } from '@/lib/curriculum-index'
import type { TrilhaResumo } from '@/lib/trilhas/resumo'
import type { NumerosDoProduto } from '@/lib/numeros-tipos'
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


export function LearnView({ ptModules, enModules, musicas, trilhas, numeros }: {
  ptModules: ModuleSummary[]
  enModules: ModuleSummary[]
  musicas: number
  trilhas: TrilhaResumo[]
  numeros: NumerosDoProduto
}) {
  const { studentId } = useParams<{ studentId: string }>()
  const [student, setStudent] = useState<StudentData | null>(null)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [dueCount, setDueCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  // "not found" and "could not load" must not look the same: for a student whose
  // only credential is this link, a network hiccup reading as "you do not exist"
  // is alarming and wrong.
  const [loadFailed, setLoadFailed] = useState(false)
  // Segunda linha de defesa. A página já desvia para /entrar antes de chegar
  // aqui; isto cobre o caso de a sessão expirar com a tela aberta, que é
  // quando o 403 chega sem ninguém esperar.
  const [precisaEntrar, setPrecisaEntrar] = useState(false)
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
        if (r.status === 403) return { precisaEntrar: true }
        if (!r.ok) throw new Error(String(r.status))
        return r.json()
      })
      .then(data => {
        if (data.precisaEntrar) setPrecisaEntrar(true)
        else setStudent(data.student)
        setLoading(false)
      })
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
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)' }}>
      <div style={{ fontSize: 14, color: 'var(--ink3)' }}>{uiStrings('en-US').loading}</div>
    </div>
  )
  // "Sem acesso" e "não carregou" não podem ter a mesma cara: um se resolve
  // entrando, o outro só esperando. Dizer a palavra errada manda a pessoa
  // apertar "tentar de novo" para sempre.
  if (precisaEntrar) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)', padding: '2rem' }}>
        <div style={{ textAlign: 'center', maxWidth: 360 }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '.9rem', color: 'var(--ink3)' }}>
            <Icon name="key" size={28} />
          </div>
          <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 20, fontWeight: 700, marginBottom: '.4rem' }}>
            Entre para continuar
          </div>
          <div style={{ fontSize: 13.5, color: 'var(--ink2)', lineHeight: 1.6, marginBottom: '1.1rem' }}>
            Esta conta tem senha, então o link sozinho não abre o curso — é o que
            impede que quem receber o link leia o que é seu. Nada se perdeu.
          </div>
          <Link
            href="/entrar"
            style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '.7rem 1.4rem', borderRadius: 999, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 14.5, fontWeight: 700, textDecoration: 'none' }}
          >
            Entrar na minha conta
          </Link>
        </div>
      </div>
    )
  }

  if (loadFailed) {
    const tf = uiStrings('en-US')
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)', padding: '2rem' }}>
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
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)' }}>
      <div style={{ fontSize: 14, color: 'var(--ink3)' }}>{uiStrings('en-US').studentNotFound}</div>
    </div>
  )

  const isEN = (student.course ?? student.testResult?.course) === 'en'
  const modules = isEN ? enModules : ptModules
  // The chrome follows the learner's own language: the opposite of the course.
  const t = uiStrings(isEN ? 'en-US' : 'pt-BR')
  const completedSet = new Set(student.lessons.map(l => chaveDaUnidade(l.moduleId, l.unitIndex)))
  /*
   * O SELO DO NÍVEL, que era ilegível no tema claro.
   *
   * Ele mora no cabeçalho, que é --panel: escuro nos DOIS temas. A cor do
   * nível (`levelTone().ink`) é escura no tema claro — azul-petróleo #1d5560
   * para A1 — então era texto escuro sobre fundo quase preto: 1,6 de
   * contraste. Justo o número que a pessoa abre o portal para conferir.
   *
   * O par bg/ink de lib/levels existe exatamente para isto: é desenhado
   * para ser um chip legível em qualquer tema. Usar o par inteiro em vez de
   * só o ink resolve nos dois, e de graça dá ao selo a cara de selo.
   */
  const lvl = student.testResult ? levelTone(student.testResult.level) : null

  const totalUnits = modules.reduce((s, m) => s + m.units.length, 0)
  /**
   * Conta só o que é DESTE curso — e não `student.lessons.length`.
   *
   * `StudentLesson` guarda o progresso de tudo no mesmo lugar: as unidades do
   * A1–C2 e as lições das trilhas, que gravam `moduleId: 'viagem-6'` pela
   * mesma rota. `totalUnits` conta só os módulos do curso. Então quem fizesse
   * as trilhas — ou seja, quem paga — via a barra passar de 100%: trinta e
   * nove lições de trilha somadas contra cinquenta unidades de curso.
   *
   * Contar pelo conjunto, módulo a módulo, torna isso impossível por
   * construção: o máximo é o número de unidades que existem. Resolve junto o
   * caso de quem trocou de curso e carrega as linhas do curso antigo.
   */
  const totalDone = modules.reduce(
    (s, m) => s + m.units.filter((_, i) => completedSet.has(chaveDaUnidade(m.id, i))).length,
    0,
  )
  const overallPct = totalUnits > 0 ? Math.round((totalDone / totalUnits) * 100) : 0

  // Para onde o painel aponta. A lista vem de lib/atalhos para que um teste
  // consiga olhar para ela sem montar a tela inteira.
  const proxima = proximaUnidade(modules, completedSet)
  const tudoFeito = totalUnits > 0 && totalDone >= totalUnits
  const atalhos = atalhosDoAluno({
    studentId,
    modules,
    feitas: completedSet,
    temTrilhas: isEN,
    trilhaAtiva,
    paraRevisar: dueCount,
    musicas,
    t,
  })

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
      {/* ───────────── Cabeçalho ─────────────
          Maior, e alinhado com o corpo. Antes ele era uma faixa de 1,5rem
          com a saudação, dois botõezinhos e um fio de progresso de 5px, e
          num computador a coluna de 620px deixava metade da tela vazia ao
          lado. O número do progresso agora é um número, do tamanho de um
          número — é o que a pessoa vem conferir. */}
      <div style={{ background: 'var(--panel)', color: 'var(--on-panel)', padding: 'calc(clamp(1.75rem, 5vw, 2.75rem) + env(safe-area-inset-top, 0px)) 1.5rem clamp(1.5rem, 4vw, 2rem)' }}>
        <div style={{ maxWidth: 780, margin: '0 auto' }}>
          <div style={{ fontSize: 12, color: 'color-mix(in srgb, var(--on-panel) 45%, transparent)', marginBottom: '.5rem', textTransform: 'uppercase', letterSpacing: '.07em' }}>
            {isEN ? '🇺🇸' : '🇧🇷'} {t.courseLabel} · LinguaKit
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 'clamp(26px, 6.5vw, 38px)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1, margin: 0 }}>
                {t.hello}, {student.name} 👋
              </h1>
              {student.testResult && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginTop: '.7rem', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 18, fontWeight: 700, color: lvl?.ink ?? 'var(--on-panel)', background: lvl?.bg ?? 'color-mix(in srgb, var(--on-panel) 12%, transparent)', borderRadius: 8, padding: '.15rem .65rem' }}>
                    {student.testResult.level}
                  </span>
                  <span style={{ fontSize: 13, color: 'color-mix(in srgb, var(--on-panel) 58%, transparent)' }}>
                    {student.testResult.levelName} · {student.testResult.totalScore}/30 ({student.testResult.pct}%)
                  </span>
                </div>
              )}
            </div>

            {/* Sair mora dentro da Conta, que é onde também se cria a conta,
                se vê o plano e se recupera um pagamento que não caiu. Dúvidas
                desceu para a grade: lá ela é um quadrado do tamanho do dedo,
                e não um botãozinho de 12px espremido na saudação. */}
            <Link
              href={`/learn/${studentId}/conta`}
              style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '.5rem 1rem', borderRadius: 999, border: '1px solid color-mix(in srgb, var(--on-panel) 28%, transparent)', color: 'var(--on-panel)', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}
            >
              {t.myAccount}
            </Link>
          </div>

          {/* O progresso geral, com o número em tamanho de número. */}
          <div style={{ marginTop: 'clamp(1.25rem, 4vw, 1.75rem)', display: 'flex', alignItems: 'flex-end', gap: '1rem' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12.5, color: 'color-mix(in srgb, var(--on-panel) 52%, transparent)', marginBottom: '.45rem' }}>
                <span>{t.overallProgress}</span>
                <span>{t.unitsCompleted(totalDone, totalUnits)}</span>
              </div>
              <div style={{ height: 8, background: 'color-mix(in srgb, var(--on-panel) 16%, transparent)', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ height: 8, borderRadius: 999, background: 'var(--accent)', width: `${overallPct}%`, transition: 'width .6s var(--saida)' }} />
              </div>
            </div>
            <div style={{ flexShrink: 0, fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 'clamp(28px, 7vw, 40px)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1 }}>
              {overallPct}<span style={{ fontSize: '.5em', opacity: .6 }}>%</span>
            </div>
          </div>
        </div>
      </div>

      {/* ───────────── O painel ─────────────
          Um cartão largo para retomar, e a grade de quadrados. É aqui que a
          tela deixou de ser uma pilha de avisos e virou um lugar de onde se
          sai para algum lado. */}
      <div className="lk-escada" style={{ padding: 'clamp(1.25rem, 4vw, 1.75rem) 1.5rem 0', maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 'clamp(1.25rem, 4vw, 1.75rem)' }}>
        <CartaoRetomar
          unidade={proxima}
          href={proxima ? `/learn/${studentId}/lesson/${proxima.moduloId}/${proxima.unidadeIndice}` : '#'}
          tudoFeito={tudoFeito}
          t={t}
        />
        <GradeDeAtalhos atalhos={atalhos} t={t} />
      </div>

      {/* As trilhas, só no curso de inglês: é lá que elas existem. */}
      {isEN && (
        <TrilhasHome
          studentId={studentId}
          trilhas={trilhas}
          niveis={modules}
          lessons={student.lessons}
          quantasMusicas={musicas}
          t={t}
          aoEscolher={id => setTrilhaAtiva(id || 'geral')}
        />
      )}

      {/* O convite para assinar vem LOGO DEPOIS das trilhas, e não no rodapé:
          é olhando as trilhas que a pessoa entende o que está fechado. Antes
          daqui, /assinar só existia dentro de "Minha conta" e atrás de um
          cadeado — ou seja, quem estava gostando do curso nunca via a porta.
          Quem já assinou recebe uma linha discreta no lugar do anúncio. */}
      {isEN && student && (
        <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 780, margin: '0 auto' }}>
          <ConviteAssinatura
            studentId={studentId}
            aluno={{ plan: student.plan, planStatus: student.planStatus, renewsAt: student.renewsAt }}
            numeros={numeros}
          />
        </div>
      )}

      {/* Quem não tem conta ainda: o convite para criar uma, com o link como
          saída de emergência enquanto ela não existe. */}
      {student && !student.email && <SaveLinkNote studentId={studentId} t={t} />}

      {/* A fila de revisão saiu daqui: virou o quadrado que acende na
          grade, com a mesma contagem. Dois lugares dizendo o mesmo número é
          como o número passa a estar errado num deles. */}

      {/* Your mistakes */}
      <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 780, margin: '0 auto' }}>
        <MyMistakes attempts={attempts} modules={modules} t={t} />
      </div>

      {/* A palavra do dia também é um quadrado agora. */}

      {/* Course accent */}
      {student && (
        <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 780, margin: '0 auto' }}>
          <AccentPicker
            studentId={studentId}
            course={student.course ?? student.testResult?.course}
            current={student.accent}
            t={t}
          />
        </div>
      )}

      {/* Module list */}
      <div className="lk-escada" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '.75rem', maxWidth: 780, margin: '0 auto' }}>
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
    <div style={{ padding: '1.5rem 1.5rem 0', maxWidth: 780, margin: '0 auto' }}>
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
