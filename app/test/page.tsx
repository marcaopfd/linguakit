'use client'

import { useEffect, useState, Suspense } from 'react'
import { CodigoDeRecuperacao } from '@/components/CodigoDeRecuperacao'
import { Icon, type IconName } from '@/components/Icon'
import { useSearchParams } from 'next/navigation'
import { Caramelo } from '@/components/Caramelo'
import { CoursePicker } from '@/components/CoursePicker'
import { origemGuardada } from '@/components/GuardaAOrigem'
import {
  NOME_DO_NIVEL, QUESTOES_POR_SECAO, SECTIONS_EN, SECTIONS_PT, TOTAL_DE_QUESTOES,
  ACERTOS_MINIMOS, NIVEIS, calculateResult, ondeSeEnsina, opcoesNaTela, respondidas, revisar,
  type ItemRevisado,
} from '@/lib/placement-test'

// ── Level descriptions ────────────────────────────────────────────────────────
const LEVELS_PT: Record<string, { name: string; desc: string; color: string }> = {
  A1: { name: NOME_DO_NIVEL.pt.A1, color: 'var(--lvl-a1-ink)', desc: 'You\'re at the start of your Portuguese journey. Your first lessons will focus on greetings, numbers, family, and basic survival phrases.' },
  A2: { name: NOME_DO_NIVEL.pt.A2, color: 'var(--lvl-a2-ink)', desc: 'You have the foundations. Now it\'s time to build real conversational ability — past tense, making plans, expressing opinions, and navigating daily life.' },
  B1: { name: NOME_DO_NIVEL.pt.B1, color: 'var(--lvl-b1-ink)', desc: 'You can hold a conversation! The focus now is on complex grammar (subjunctive, conditionals), more nuanced vocabulary, and Brazilian media.' },
  B2: { name: NOME_DO_NIVEL.pt.B2, color: 'var(--lvl-b2-ink)', desc: 'You\'re near-fluent. Lessons focus on formal register, sophisticated argument, literature, advanced grammar, and cultural depth.' },
  C1: { name: NOME_DO_NIVEL.pt.C1, color: 'var(--lvl-c1-ink)', desc: 'You operate at a high level. Focus on idiomatic expression, regional variation, register switching, and elegant Portuguese.' },
  C2: { name: NOME_DO_NIVEL.pt.C2, color: 'var(--lvl-c2-ink)', desc: 'Near-native mastery. You can access all of Brazilian culture — literature, comedy, formal discourse — in its original form.' },
}

const LEVELS_EN: Record<string, { name: string; desc: string; color: string }> = {
  A1: { name: NOME_DO_NIVEL.en.A1, color: 'var(--lvl-a1-ink)', desc: 'Você está no começo da sua jornada em inglês. Suas primeiras aulas vão focar em cumprimentos, números, família e frases essenciais de sobrevivência.' },
  A2: { name: NOME_DO_NIVEL.en.A2, color: 'var(--lvl-a2-ink)', desc: 'Você tem as bases. Agora é hora de construir habilidade conversacional real — passado, planos futuros, expressar opiniões e navegar o dia a dia em inglês.' },
  B1: { name: NOME_DO_NIVEL.en.B1, color: 'var(--lvl-b1-ink)', desc: 'Você consegue se comunicar! O foco agora é em gramática complexa (condicionais, voz passiva), vocabulário mais rico e compreensão de mídia em inglês.' },
  B2: { name: NOME_DO_NIVEL.en.B2, color: 'var(--lvl-b2-ink)', desc: 'Você está quase fluente. As aulas focam em registro formal, argumentação sofisticada, phrasal verbs e profundidade cultural do mundo anglófono.' },
  C1: { name: NOME_DO_NIVEL.en.C1, color: 'var(--lvl-c1-ink)', desc: 'Você opera em alto nível. Foco em expressões idiomáticas, variação regional, alternância de registro e inglês elegante.' },
  C2: { name: NOME_DO_NIVEL.en.C2, color: 'var(--lvl-c2-ink)', desc: 'Maestria quase nativa. Você consegue acessar toda a cultura anglófona — literatura, humor, discurso formal — em sua forma original.' },
}

type Screen = 'welcome' | 'test' | 'result'

function TestPageInner() {
  const searchParams = useSearchParams()
  const lang = searchParams.get('lang') === 'en' ? 'en' : 'pt'
  const isEN = lang === 'en'

  const SECTIONS = isEN ? SECTIONS_EN : SECTIONS_PT
  const LEVELS = isEN ? LEVELS_EN : LEVELS_PT

  const [screen, setScreen] = useState<Screen>('welcome')
  const [studentName, setStudentName] = useState('')
  const [currentSection, setCurrentSection] = useState(0)
  const [answers, setAnswers] = useState<Record<string, (number | null)[]>>(
    Object.fromEntries(SECTIONS.map(s => [s.id, Array(QUESTOES_POR_SECAO).fill(null)]))
  )
  const [result, setResult] = useState<null | ReturnType<typeof calculateResult>>(null)
  const [saveStatus, setSaveStatus] = useState<'saving' | 'ok' | 'fail'>('saving')
  /*
   * O aviso de questões em branco, armado no primeiro clique.
   *
   * Não é um `confirm()` do navegador: ele some da tela junto com a lista do
   * que ficou em branco, e no celular chega como uma caixa de sistema que a
   * pessoa fecha no reflexo. Aqui o primeiro clique mostra o aviso ao lado do
   * próprio botão e o segundo segue em frente — ninguém é impedido de
   * avançar, só avisado.
   */
  const [avisado, setAvisado] = useState(false)
  const [savedStudentId, setSavedStudentId] = useState<string | null>(null)

  function startTest() { setScreen('test'); setCurrentSection(0) }

  function selectAnswer(qi: number, oi: number) {
    const sec = SECTIONS[currentSection]
    // Qualquer resposta desarma o aviso, e não só a que completa a seção.
    // O aviso diz um NÚMERO ("você deixou 6 sem responder"), e quem responde
    // mais uma mudou esse número: confirmar sem ver o número novo seria
    // concordar com uma frase que não está mais na tela. Encontrado fazendo
    // o teste no navegador — o aviso dizia 6, eu respondia uma, e o clique
    // seguinte passava direto com 5 em branco.
    setAvisado(false)
    setAnswers(prev => ({ ...prev, [sec.id]: prev[sec.id].map((a, i) => i === qi ? oi : a) }))
  }

  function nextSection() {
    // Primeiro clique com questão em branco só avisa. O segundo passa: a
    // pessoa pode ter pulado de propósito, e prender alguém numa prova de
    // nivelamento é o jeito mais rápido de ela fechar a aba.
    if (emBrancoAqui > 0 && !avisado) {
      setAvisado(true)
      return
    }
    setAvisado(false)

    if (currentSection < SECTIONS.length - 1) {
      setCurrentSection(c => c + 1)
      window.scrollTo(0, 0)
    } else {
      const raw = calculateResult(answers, SECTIONS)
      const r = { ...raw, levelName: LEVELS[raw.level]?.name ?? raw.level, recommendation: raw.level }
      setResult(r)
      setScreen('result')
      saveResult(studentName)
    }
  }

  function prevSection() {
    if (currentSection > 0) { setAvisado(false); setCurrentSection(c => c - 1); window.scrollTo(0, 0) }
  }

  const totalAnswered = respondidas(answers, SECTIONS)

  /** Quantas ficaram em branco NESTA seção, que é por onde a pessoa passa. */
  const emBrancoAqui = answers[SECTIONS[currentSection].id].filter(a => a === null).length

  async function saveResult(name: string) {
    setSaveStatus('saving')
    try {
      // Vão as RESPOSTAS, não a nota. Quem fecha o resultado é o servidor,
      // com a mesma `calculateResult` que roda aqui — antes dava para pôr um
      // C2 no painel do professor com um POST à mão. Ver app/api/results.
      const res = await fetch('/api/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, course: lang, answers, origem: origemGuardada() }),
      })
      if (res.ok) {
        const data = await res.json()
        setSavedStudentId(data.studentId ?? null)
        setSaveStatus('ok')
      } else {
        setSaveStatus('fail')
      }
    } catch {
      setSaveStatus('fail')
    }
  }

  if (screen === 'welcome') {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem 1.5rem', textAlign: 'center', background: 'var(--cream)' }}>
        <div style={{ marginBottom: '.75rem', color: 'var(--ink)' }}>
          <Caramelo mood="idle" size={92} />
        </div>
        <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 28, fontWeight: 700, marginBottom: '.3rem' }}>
          {isEN ? 'English Level Test' : 'Portuguese Level Test'}
        </h1>
        <p style={{ fontSize: 14, color: 'var(--ink3)', marginBottom: '2rem' }}>LinguaKit · by Marcos</p>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '1.5rem', maxWidth: 420, width: '100%', textAlign: 'left', marginBottom: '1.5rem' }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: '.75rem' }}>{isEN ? 'O que esperar' : 'What to expect'}</h3>
          {(isEN ? [
            ['pencil', `${TOTAL_DE_QUESTOES} questões — cinco por nível, do A1 ao C2`],
            ['clock', 'Leva cerca de 10 minutos — não tem pressa'],
            ['target', 'Você sai com um nível, de A1 (iniciante) a C2 (proficiente)'],
            ['flag', 'No fim você já começa o curso, na unidade certa para o seu nível'],
          ] : [
            ['pencil', `${TOTAL_DE_QUESTOES} questions — five at each level, A1 to C2`],
            ['clock', 'Takes about 10 minutes — take your time, no rush'],
            ['target', 'You come out with a level, from A1 (beginner) to C2 (proficient)'],
            ['flag', 'You start the course right after, at the unit that fits your level'],
          ]).map(([icon, text]) => (
            <div key={text} style={{ display: 'flex', alignItems: 'flex-start', gap: '.6rem', marginBottom: '.6rem', fontSize: 13, color: 'var(--ink2)', lineHeight: 1.5 }}>
              <span style={{ flexShrink: 0, color: 'var(--ink3)', marginTop: 1 }}><Icon name={icon as IconName} size={16} /></span>
              <span>{text}</span>
            </div>
          ))}
        </div>

        <div style={{ maxWidth: 420, width: '100%', marginBottom: '1rem' }}>
          <label style={{ display: 'block' }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: '.4rem' }}>
            {isEN ? 'Seu primeiro nome' : 'Your first name'}
          </span>
          <input
            type="text"
            placeholder={isEN ? 'ex: Carlos' : 'e.g. Sarah'}
            value={studentName}
            onChange={e => setStudentName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && studentName && startTest()}
            style={{ width: '100%', border: '1.5px solid var(--border)', borderRadius: 10, padding: '.7rem .9rem', fontFamily: 'inherit', background: 'var(--surface)' }}
          />
          </label>
        </div>
        <button
          onClick={startTest}
          disabled={!studentName}
          /* O rótulo acompanha o fundo. Desligado, o fundo é --border
             (cinza-claro no tema claro) e a cor era --on-panel (creme):
             1,2 de contraste, ou seja, um botão sem texto. */
          style={{ width: '100%', maxWidth: 420, background: studentName ? 'var(--panel)' : 'var(--border)', color: studentName ? 'var(--on-panel)' : 'var(--ink3)', border: 'none', borderRadius: 12, padding: '.9rem', fontSize: 16, fontWeight: 600, cursor: studentName ? 'pointer' : 'default', fontFamily: 'inherit' }}
        >
          {isEN ? 'Começar o teste →' : 'Start the test →'}
        </button>
      </div>
    )
  }

  if (screen === 'test') {
    const sec = SECTIONS[currentSection]
    const isLast = currentSection === SECTIONS.length - 1
    const pct = Math.round((totalAnswered / TOTAL_DE_QUESTOES) * 100)

    return (
      <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
        <div style={{ position: 'sticky', top: 0, background: 'var(--surface)', borderBottom: '1px solid var(--border)', padding: 'calc(.85rem + env(safe-area-inset-top, 0px)) 1.5rem .85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 10 }}>
          <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 16, fontWeight: 700 }}>{isEN ? '🇺🇸' : '🇧🇷'} LinguaKit</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem' }}>
            <div style={{ width: 120, height: 4, background: 'var(--border)', borderRadius: 2 }}>
              {/* --ink, não --panel: a barra corre sobre --surface, e no
                  tema escuro --panel É --surface. A barra de progresso do
                  teste de nivelamento simplesmente não aparecia. */}
              <div style={{ height: 4, background: 'var(--ink)', borderRadius: 2, width: `${pct}%`, transition: 'width .4s' }} />
            </div>
            <span style={{ fontSize: 12, color: 'var(--ink3)' }}>{totalAnswered} / {TOTAL_DE_QUESTOES}</span>
          </div>
        </div>

        <div style={{ maxWidth: 600, margin: '0 auto', padding: '1.5rem 1.5rem 6rem' }}>
          <div style={{ background: 'var(--paper)', borderRadius: 12, padding: '.85rem 1.1rem', marginBottom: '1.1rem', display: 'flex', alignItems: 'center', gap: '.75rem' }}>
            {/* Neutro de propósito. A seção carregava um token de nível — a de
                vocabulário usava o do A1 — e uma questão de C2 dentro dela
                aparecia com a cara de um A1. Nível agora é do item. */}
            <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 13, fontWeight: 700, padding: '.2rem .6rem', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink2)', flexShrink: 0 }}>
              {sec.emoji} {sec.name}
            </div>
            <p style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.5 }}>{sec.desc} ({currentSection + 1} of 5)</p>
          </div>

          {sec.questions.map((q, qi) => {
            const selected = answers[sec.id][qi]
            const globalNum = currentSection * QUESTOES_POR_SECAO + qi + 1
            return (
              <div key={qi} style={{ background: 'var(--surface)', border: `1px solid ${selected !== null ? 'var(--green)' : 'var(--border)'}`, borderRadius: 14, padding: '1.1rem', marginBottom: '.75rem', transition: 'border-color .15s' }}>
                {/*
                  * DURANTE A PROVA NÃO SE DIZ O NÍVEL DA QUESTÃO.
                  *
                  * O selo estava aqui, e ele contava para a pessoa o que ela
                  * ainda não sabia sobre si mesma. Quem lê "C2" antes de ler
                  * a pergunta já decidiu que não sabe, e chuta ou pula; quem
                  * lê "A1" e trava sai humilhado por uma questão que o teste
                  * pôs ali justamente para começar fácil. Nos dois casos o
                  * selo mede a confiança da pessoa, e não a língua dela.
                  *
                  * Ele volta inteiro na revisão do resultado, que é onde
                  * serve: lá o nível explica o acerto e o erro em vez de
                  * antecipá-los. A cor continua vindo do nível do item — é
                  * só na tela de revisão que ela aparece.
                  */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginBottom: '.4rem' }}>
                  <span style={{ fontSize: 11, color: 'var(--ink3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.06em' }}>
                    {isEN ? 'Questão' : 'Question'} {globalNum}
                  </span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.5, marginBottom: '.85rem', whiteSpace: 'pre-line' }}>{q.text}</div>
                {/* A ordem vem de opcoesNaTela: o banco guarda a resposta certa
                    quase sempre na mesma posição, e sem girar aqui quem
                    clicasse na segunda alternativa das trinta questões saía
                    classificado como C2. O índice do banco viaja em
                    `original`, então a correção não muda. */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '.4rem' }}>
                  {opcoesNaTela(q, currentSection, qi).map(opcao => (
                    <button key={opcao.original} onClick={() => selectAnswer(qi, opcao.original)} style={{ width: '100%', textAlign: 'left', padding: '.65rem .9rem', border: `1.5px solid ${selected === opcao.original ? 'var(--ink)' : 'var(--border)'}`, borderRadius: 8, fontSize: 14, background: selected === opcao.original ? 'var(--panel)' : 'var(--surface)', color: selected === opcao.original ? 'var(--on-panel)' : 'var(--ink)', cursor: 'pointer', fontFamily: 'inherit', transition: 'all .12s', lineHeight: 1.4 }}>
                      {opcao.texto}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: 'var(--surface)', borderTop: '1px solid var(--border)', padding: '.85rem 1.5rem calc(.85rem + env(safe-area-inset-bottom, 0px))' }}>
          {avisado && emBrancoAqui > 0 && (
            <div
              role="alert"
              style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', background: 'var(--gold-light)', border: '1px solid #e8d48a', borderRadius: 10, padding: '.6rem .8rem', marginBottom: '.6rem', fontSize: 13, lineHeight: 1.45, color: 'var(--note-ink)' }}
            >
              <span style={{ flexShrink: 0, marginTop: 1 }}><Icon name="target" size={15} /></span>
              <span>
                {isEN
                  ? `Você deixou ${emBrancoAqui} ${emBrancoAqui === 1 ? 'questão' : 'questões'} sem responder. ${emBrancoAqui === 1 ? 'Ela conta' : 'Elas contam'} como erro no resultado — toque de novo para continuar assim mesmo.`
                  : `You left ${emBrancoAqui} ${emBrancoAqui === 1 ? 'question' : 'questions'} blank. ${emBrancoAqui === 1 ? 'It counts' : 'They count'} as wrong in your result — tap again to carry on anyway.`}
              </span>
            </div>
          )}
          <div style={{ display: 'flex', gap: '.6rem' }}>
          {currentSection > 0 && (
            <button onClick={prevSection} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, flex: 1, padding: '.8rem', borderRadius: 10, fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', border: '1.5px solid var(--border)', background: 'var(--paper)', color: 'var(--ink)' }}>
              ← {isEN ? 'Voltar' : 'Back'}
            </button>
          )}
          <button onClick={nextSection} style={{ flex: 1, minHeight: 44, padding: '.8rem', borderRadius: 10, fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', border: 'none', background: isLast ? 'var(--accent)' : 'var(--panel)', color: isLast ? 'var(--on-accent)' : 'var(--on-panel)' }}>
            {avisado && emBrancoAqui > 0
              ? (isEN ? 'Continuar mesmo assim →' : 'Carry on anyway →')
              : isLast ? (isEN ? 'Ver meu resultado →' : 'See my result →') : (isEN ? 'Próxima seção →' : 'Next section →')}
          </button>
          </div>
        </div>
      </div>
    )
  }

  if (screen === 'result' && result) {
    const lvl = LEVELS[result.level]
    const modNames: Record<string, string> = isEN ? {
      A1: 'Módulo 1 — A1: Iniciante', A2: 'Módulo 2 — A2: Básico',
      B1: 'Módulo 3 — B1: Intermediário', B2: 'Módulo 4 — B2: Intermediário Avançado',
      C1: 'Módulo 5 — C1: Avançado', C2: 'Módulo 6 — C2: Proficiente',
    } : {
      A1: 'Module 1 — A1: Complete Beginner', A2: 'Module 2 — A2: Basic',
      B1: 'Module 3 — B1: Intermediate', B2: 'Module 4 — B2: Upper Intermediate',
      C1: 'Module 5 — C1: Advanced', C2: 'Module 6 — C2: Proficient',
    }
    const skillLabels: Record<string, string> = isEN
      ? { vocab: 'Vocabulário', grammar: 'Gramática', reading: 'Leitura', listening: 'Compreensão', writing: 'Uso do Inglês' }
      : { vocab: 'Vocabulary', grammar: 'Grammar', reading: 'Reading', listening: 'Comprehension', writing: 'Language Use' }

    return (
      <div style={{ minHeight: '100dvh', background: 'var(--cream)' }}>
        <div style={{ background: 'var(--panel)', color: 'var(--on-panel)', padding: '2.5rem 1.5rem 2rem', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 200, fontWeight: 700, color: 'rgba(255,255,255,.04)', pointerEvents: 'none', userSelect: 'none' }}>{result.level}</div>
          {/* Pleased at any level: finishing thirty questions in a language you
              are still learning is the achievement, and a disappointed dog on
              the screen where someone decides whether to carry on would be a
              terrible thing to meet. */}
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '.4rem', color: 'var(--on-panel)', position: 'relative' }}>
            <Caramelo mood="happy" size={76} />
          </div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,.5)', marginBottom: '.5rem', position: 'relative' }}>{studentName ? studentName + (isEN ? ' — resultado' : '\'s result') : (isEN ? 'Seu resultado' : 'Your result')}</div>
          <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 48, fontWeight: 700, marginBottom: '.25rem' }}>{result.level}</div>
          <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 20, fontWeight: 600, marginBottom: '.5rem' }}>{lvl.name}</div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,.5)' }}>{result.totalCorrect} / {TOTAL_DE_QUESTOES} {isEN ? 'corretas' : 'correct'} ({result.pct}%)</div>
        </div>

        <div style={{ maxWidth: 560, margin: '0 auto', padding: '1.5rem 1.5rem 3rem' }}>
          {/* Por que deu este nível.
              
              A régua é a contagem de acertos, e a escala inteira fica à
              vista: a pessoa vê onde caiu e quanto falta para o próximo.
              Esconder isso seria pedir que ela confiasse num número.
              
              O desempenho por faixa de dificuldade continua embaixo, como
              diagnóstico — não é mais o que decide o nível. */}
          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink3)', marginBottom: '.6rem' }}>
              <Icon name="target" size={14} /> {isEN ? 'Por que este nível' : 'Why this level'}
            </div>
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
              {NIVEIS.map((lv, i) => {
                const de = ACERTOS_MINIMOS[lv]
                const ate = i < NIVEIS.length - 1 ? ACERTOS_MINIMOS[NIVEIS[i + 1]] - 1 : TOTAL_DE_QUESTOES
                const aqui = lv === result.level
                return (
                  <div key={lv} style={{ display: 'flex', alignItems: 'center', gap: '.7rem', padding: '.5rem .9rem', borderTop: i === 0 ? 'none' : '1px solid var(--border)', background: aqui ? 'var(--ok-bg)' : 'transparent' }}>
                    <span style={{ flexShrink: 0, width: 28, fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 13.5, fontWeight: 700, color: aqui ? 'var(--ok-ink)' : 'var(--ink3)' }}>{lv}</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: aqui ? 'var(--ok-ink)' : 'var(--ink3)', fontVariantNumeric: 'tabular-nums' }}>
                      {de === ate ? de : `${de}–${ate}`} {isEN ? 'acertos' : 'correct'}
                    </span>
                    {aqui && (
                      <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 700, color: 'var(--ok-ink)' }}>
                        {isEN ? `você: ${result.totalCorrect}` : `you: ${result.totalCorrect}`}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
            <p style={{ fontSize: 12, color: 'var(--ink3)', lineHeight: 1.5, margin: '.5rem 0 0' }}>
              {isEN
                ? 'Cada nível tem cinco questões, e são quatro alternativas: quem responde ao acaso acerta umas sete. Por isso o A1 vai até 12 — abaixo disso não dá para afirmar nada.'
                : 'Each level has five questions and four options, so answering at random gets about seven right. That is why A1 reaches 12 — below that, nothing can be claimed.'}
            </p>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink3)', marginBottom: '.6rem' }}><Icon name="chart" size={14} /> {isEN ? 'Detalhamento por área' : 'Skills breakdown'}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
              {SECTIONS.map(sec => {
                const p = result.skillPcts[sec.id]
                const correct = result.sectionScores[sec.id]
                return (
                  <div key={sec.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '.75rem' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: '.3rem' }}>{sec.emoji} {sec.name}</div>
                    <div style={{ height: 5, background: 'var(--border)', borderRadius: 3, marginBottom: '.25rem' }}>
                      <div style={{ height: 5, borderRadius: 3, background: 'var(--green)', width: `${p}%`, transition: 'width .8s .2s' }} />
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--ink3)' }}>{correct}/{QUESTOES_POR_SECAO} · {p}%</div>
                  </div>
                )
              })}
            </div>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink3)', marginBottom: '.6rem' }}><Icon name="check" size={14} /> {isEN ? 'Pontos fortes' : 'Strengths'}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '.4rem' }}>
              {result.strengths.length === 0 ? (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', fontSize: 13, lineHeight: 1.5, padding: '.5rem .7rem', borderRadius: 8, background: 'var(--green-light)', color: 'var(--ok-ink)' }}>
                  <span style={{ fontWeight: 700 }}>✓</span> {isEN ? 'Você demonstrou esforço em todas as áreas — continue!' : 'You showed effort across all areas — keep going!'}
                </div>
              ) : result.strengths.slice(0, 3).map(id => (
                <div key={id} style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', fontSize: 13, lineHeight: 1.5, padding: '.5rem .7rem', borderRadius: 8, background: 'var(--green-light)', color: 'var(--ok-ink)' }}>
                  <span style={{ fontWeight: 700 }}>✓</span> {skillLabels[id]} — {result.skillPcts[id]}% {isEN ? 'correto' : 'correct'}
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink3)', marginBottom: '.6rem' }}><Icon name="pin" size={14} /> {isEN ? 'Áreas para focar' : 'Areas to focus on'}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '.4rem' }}>
              {result.weaknesses.length === 0 ? (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', fontSize: 13, lineHeight: 1.5, padding: '.5rem .7rem', borderRadius: 8, background: 'var(--red-light)', color: 'var(--red)' }}>
                  <span style={{ fontWeight: 700 }}>→</span> {isEN ? 'Ótimo desempenho! Continue se desafiando.' : 'Great performance! Keep challenging yourself.'}
                </div>
              ) : result.weaknesses.map(id => (
                <div key={id} style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', fontSize: 13, lineHeight: 1.5, padding: '.5rem .7rem', borderRadius: 8, background: 'var(--red-light)', color: 'var(--red)' }}>
                  <span style={{ fontWeight: 700 }}>→</span> {skillLabels[id]} ({result.skillPcts[id]}%)
                </div>
              ))}
            </div>
          </div>

          <RevisaoDoTeste itens={revisar(answers, SECTIONS)} isEN={isEN} course={lang} studentId={savedStudentId} />

          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink3)', marginBottom: '.6rem' }}><Icon name="target" size={14} /> {isEN ? 'Ponto de partida recomendado' : 'Recommended starting point'}</div>
            <div style={{ background: 'var(--gold-light)', border: '1px solid #e8d48a', borderRadius: 12, padding: '1rem 1.1rem' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--note-ink)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: '.4rem' }}>{isEN ? 'Comece aqui' : 'Start here'}</div>
              <div style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 20, fontWeight: 700, color: 'var(--ink)', marginBottom: '.25rem' }}>{modNames[result.level]}</div>
              <div style={{ fontSize: 13, color: 'var(--note-ink)', lineHeight: 1.55 }}>{lvl.desc}</div>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink3)', marginBottom: '.6rem' }}><Icon name="flag" size={14} /> {isEN ? 'Seu curso' : 'Your course'}</div>
            <div style={{ background: 'var(--panel)', borderRadius: 14, padding: '1.1rem', color: 'var(--on-panel)' }}>
              {saveStatus === 'saving' && <div style={{ textAlign: 'center', padding: '.5rem 0', fontSize: 13, color: 'rgba(255,255,255,.6)' }}>⏳ {isEN ? 'Salvando seu resultado...' : 'Saving your result...'}</div>}
              {saveStatus === 'ok' && (
                <div style={{ textAlign: 'center', padding: '.5rem 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '.5rem', color: 'var(--on-panel)' }}><Icon name="check" size={34} strokeWidth={1.7} /></div>
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: '.3rem' }}>{isEN ? 'Seu curso está pronto' : 'Your course is ready'}</div>
                  <div style={{ fontSize: 13, color: 'rgba(255,255,255,.55)', lineHeight: 1.6, marginBottom: savedStudentId ? '1rem' : 0 }}>
                    {isEN
                      ? 'Comece agora, pela unidade certa para o seu nível. Você estuda no seu ritmo, sem esperar ninguém.'
                      : 'Start now, at the unit that fits your level. You go at your own pace, with nobody to wait for.'}
                  </div>
                  {savedStudentId && <CourseLink studentId={savedStudentId} isEN={isEN} />}
                </div>
              )}
              {saveStatus === 'fail' && (
                <div style={{ padding: '.25rem 0' }}>
                  {/* Antes daqui a pessoa acabava quarenta questões, a rede
                      falhava, e a única saída oferecida era copiar um código
                      à mão. Tentar outra vez é o que ela quer fazer, e o
                      pedido é idempotente: o servidor refaz a conta a partir
                      das mesmas respostas. O código fica abaixo, para o caso
                      de a segunda tentativa também falhar. */}
                  <button
                    type="button"
                    onClick={() => void saveResult(studentName)}
                    style={{
                      width: '100%', minHeight: 44, borderRadius: 999, border: 'none',
                      background: 'var(--accent)', color: 'var(--on-accent)',
                      fontSize: 14.5, fontWeight: 700, fontFamily: 'inherit',
                      cursor: 'pointer', marginBottom: '.9rem',
                    }}
                  >
                    {isEN ? 'Tentar salvar de novo' : 'Try saving again'}
                  </button>
                  <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.55)', lineHeight: 1.55, marginBottom: '.9rem' }}>
                    {isEN
                      ? 'Suas respostas não foram perdidas: elas estão nesta tela. Se a segunda tentativa também falhar, guarde o código abaixo — ele tem o seu resultado inteiro.'
                      : 'Your answers are not lost: they are still on this screen. If the second try fails too, keep the code below — it holds your whole result.'}
                  </div>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,.55)', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: '.6rem' }}>
                    {isEN ? 'Envie este código para o seu professor:' : 'Send this code to your teacher:'}
                  </div>
                  <div style={{ fontFamily: 'monospace', fontSize: 11, background: 'rgba(255,255,255,.07)', borderRadius: 8, padding: '.75rem', lineHeight: 1.6, wordBreak: 'break-all', color: '#c9e4ca' }}>
                    {buildFallbackCode(result, studentName, modNames, lang)}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return null
}

/**
 * Picks the course before the test mounts.
 *
 * The branch lives here rather than inside TestPageInner because that component
 * calls seven hooks after this point; returning early from inside it would
 * change the hook count between /test and /test?lang=en and throw on a
 * client-side navigation between them.
 */
function TestGate() {
  const chosen = useSearchParams().get('lang')
  if (chosen !== 'en' && chosen !== 'pt') return <CoursePicker />
  return <TestPageInner />
}

export default function TestPage() {
  return (
    <Suspense>
      <TestGate />
    </Suspense>
  )
}


/**
 * O gabarito, questão por questão.
 *
 * Um resultado que diz só "B1, 18 de 30" não ensina nada — a pessoa fecha a
 * aba sem saber o que errou, e o teste que ela acabou de fazer não deixa
 * nada atrás. Aqui cada erro volta com a resposta certa, com o que ela
 * marcou e com o nome da unidade que ensina aquilo: é o que transforma um
 * ponto perdido num endereço dentro do curso.
 *
 * Os erros vêm abertos e os acertos ficam atrás de um botão. Abrir trinta
 * questões de uma vez é a maneira mais rápida de ninguém ler nenhuma, e o
 * que interessa agora são as que ela não sabia.
 */
function RevisaoDoTeste({ itens, isEN, course, studentId }: {
  itens: ItemRevisado[]
  isEN: boolean
  course: 'en' | 'pt'
  /** Null enquanto o resultado ainda está salvando, ou se a gravação falhou. */
  studentId: string | null
}) {
  const [tudo, setTudo] = useState(false)
  const errados = itens.filter(i => !i.acertou)
  const lista = tudo ? itens : errados

  return (
    <div style={{ marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--ink3)', marginBottom: '.6rem' }}>
        <Icon name="pencil" size={14} /> {isEN ? 'Questão por questão' : 'Question by question'}
      </div>

      {errados.length === 0 ? (
        <div style={{ background: 'var(--green-light)', border: '1px solid #b7e4c7', borderRadius: 12, padding: '.85rem 1rem', fontSize: 13, lineHeight: 1.55, color: 'var(--ok-ink)' }}>
          {isEN
            ? `Você não errou nenhuma das ${itens.length}. Não há nada para revisar aqui.`
            : `You got all ${itens.length} right. There is nothing to review here.`}
        </div>
      ) : (
        <div style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.55, marginBottom: '.6rem' }}>
          {isEN
            ? `Você errou ${errados.length} de ${itens.length}. Cada uma abaixo diz a resposta certa e a unidade do curso que ensina aquilo.`
            : `You missed ${errados.length} of ${itens.length}. Each one below gives the right answer and the unit that teaches it.`}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
        {lista.map(item => (
          <div key={item.numero} style={{ background: 'var(--surface)', border: `1px solid ${item.acertou ? 'var(--ok-border)' : 'var(--border)'}`, borderLeft: `3px solid ${item.acertou ? 'var(--green)' : 'var(--red)'}`, borderRadius: 10, padding: '.8rem .9rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', marginBottom: '.35rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: 'var(--ink3)', fontWeight: 600 }}>
                {isEN ? 'Questão' : 'Question'} {item.numero}
              </span>
              <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.04em', padding: '.1rem .35rem', borderRadius: 4, background: `var(--lvl-${item.level.toLowerCase()}-bg)`, color: `var(--lvl-${item.level.toLowerCase()}-ink)` }}>
                {item.level}
              </span>
              <span style={{ fontSize: 11, color: 'var(--ink3)' }}>· {item.secaoNome}</span>
            </div>

            <div style={{ fontSize: 14, lineHeight: 1.45, marginBottom: '.5rem', whiteSpace: 'pre-line' }}>{item.pergunta}</div>

            {/* A certa primeiro, sempre. É o que a pessoa veio ler. */}
            <div style={{ fontSize: 13, color: 'var(--ok-ink)', fontWeight: 600, lineHeight: 1.45 }}>
              ✓ {item.certa}
            </div>

            {!item.acertou && (
              <div style={{ fontSize: 13, color: 'var(--red)', lineHeight: 1.45, marginTop: '.2rem' }}>
                {item.marcada === null
                  ? (isEN ? '— você deixou em branco' : '— you left this blank')
                  : `✗ ${isEN ? 'você marcou' : 'you answered'}: ${item.marcada}`}
              </div>
            )}

            {/*
              * O nome da unidade vira o caminho até ela.
              *
              * Dizer "o curso ensina isto em Making Plans" e parar aí deixa
              * o trabalho mais chato para a pessoa: ela acabou de errar,
              * sabe onde está a resposta e tem de ir procurar na lista de
              * módulos. Com a conta já criada, o nome é o link.
              *
              * Sem `studentId` continua sendo só texto — é o que acontece
              * enquanto o resultado salva, e quando a gravação falha. Um
              * link para /learn/null/... seria pior do que texto.
              */}
            <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: '.45rem' }}>
              {isEN ? 'O curso ensina isto em' : 'The course teaches this in'}:{' '}
              {studentId && ondeSeEnsina(course, item.ensina) ? (
                <a
                  href={`/learn/${studentId}/lesson/${ondeSeEnsina(course, item.ensina)!.mod}/${ondeSeEnsina(course, item.ensina)!.unit}`}
                  style={{ color: 'var(--ink)', fontWeight: 650, textDecoration: 'underline', textUnderlineOffset: 2, display: 'inline-block', padding: '.35rem 0' }}
                >
                  {item.ensina} →
                </a>
              ) : (
                <strong style={{ color: 'var(--ink2)' }}>{item.ensina}</strong>
              )}
            </div>
          </div>
        ))}
      </div>

      {errados.length < itens.length && (
        <button
          onClick={() => setTudo(t => !t)}
          style={{ marginTop: '.6rem', width: '100%', minHeight: 44, padding: '.7rem', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--paper)', color: 'var(--ink)', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}
        >
          {tudo
            ? (isEN ? 'Mostrar só o que eu errei' : 'Show only what I missed')
            : (isEN ? `Ver todas as ${itens.length} questões` : `See all ${itens.length} questions`)}
        </button>
      )}
    </div>
  )
}


function buildFallbackCode(result: ReturnType<typeof calculateResult>, name: string, modNames: Record<string, string>, lang: string) {
  return [
    '=== LINGUAKIT RESULT ===',
    'Student: ' + (name || 'Student'),
    'Course: ' + (lang === 'en' ? 'English (for PT speakers)' : 'Portuguese (for EN speakers)'),
    'Date: ' + new Date().toISOString().slice(0, 10),
    'Level: ' + result.level,
    'Score: ' + result.totalCorrect + '/30 (' + result.pct + '%)',
    'Recommendation: ' + modNames[result.level],
    '========================',
  ].join('\n')
}

/**
 * The student's course link, presented as the credential it is.
 *
 * A placement test creates a student without a password: this URL is the only
 * way back into the course. It used to be a plain button, so closing the tab
 * lost the account with no warning.
 */
function CourseLink({ studentId, isEN }: { studentId: string; isEN: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newsletter, setNewsletter] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [claimed, setClaimed] = useState(false)
  // O código de recuperação, mostrado uma vez só, na própria tela de sucesso.
  const [codigo, setCodigo] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [url, setUrl] = useState(`/learn/${studentId}`)

  // location is not available during the server render.
  useEffect(() => { setUrl(`${window.location.origin}/learn/${studentId}`) }, [studentId])

  const ready = email.trim().length > 0 && password.length >= 8

  async function claim(e: React.FormEvent) {
    e.preventDefault()
    if (!ready || saving) return
    setSaving(true)
    setError('')

    // A pessoa está criando a conta COM o teste já feito atrás. Se a rede
    // cair aqui sem ninguém pegar, o botão fica girando e o resultado parece
    // perdido — e ele não está.
    try {
      const res = await fetch('/api/student/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, email, password, newsletter }),
      })
      const data = await res.json().catch(() => ({} as { codigo?: string, error?: string }))

      if (res.ok) {
        setClaimed(true)
        if (data.codigo) setCodigo(data.codigo)
      }
      else setError(data.error ?? (isEN ? 'Não foi possível criar a conta.' : 'Could not create your account.'))
    } catch {
      setError(isEN
        ? 'Não deu para falar com o servidor. Veja sua conexão e tente de novo.'
        : 'Could not reach the server. Check your connection and try again.')
    }
    setSaving(false)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt(isEN ? 'Copie o seu link:' : 'Copy your link:', url)
    }
  }

  const label = (pt: string, en: string) => (isEN ? pt : en)

  if (claimed) {
    return (
      <div style={{ textAlign: 'left', background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.18)', borderRadius: 12, padding: '1rem' }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--on-panel)', marginBottom: '.3rem' }}>
          {label('✅ Conta criada', '✅ Account created')}
        </div>
        <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.6)', lineHeight: 1.55, marginBottom: '.85rem' }}>
          {label(
            'Agora você entra de qualquer aparelho com seu e-mail e senha, e estuda no seu ritmo.',
            'You can now sign in from any device with your email and password, and study at your own pace.',
          )}
        </div>
        {codigo && (
          <div style={{ marginBottom: '.85rem' }}>
            <CodigoDeRecuperacao codigo={codigo} emPortugues={isEN} />
          </div>
        )}
        <a
          href={`/learn/${studentId}`}
          style={{ display: 'block', textAlign: 'center', padding: '.7rem 1rem', background: 'var(--surface)', borderRadius: 9, color: 'var(--ink)', textDecoration: 'none', fontSize: 14, fontWeight: 700 }}
        >
          {label('📚 Começar o curso →', '📚 Start my course →')}
        </a>
      </div>
    )
  }

  return (
    <div style={{ textAlign: 'left', background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.18)', borderRadius: 12, padding: '1rem' }}>
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: '.3rem', color: 'var(--on-panel)' }}>
        {label('🔑 Crie sua conta para estudar quando quiser', '🔑 Create an account to study whenever you like')}
      </div>
      <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.6)', lineHeight: 1.55, marginBottom: '.85rem' }}>
        {label(
          'Você volta ao curso de qualquer aparelho, sem depender de guardar um link. O resultado do teste, o seu progresso e, se um dia assinar, o seu plano ficam todos na conta.',
          'You can come back from any device without keeping a link. Your test result, your progress and — if you ever subscribe — your plan all live on the account.',
        )}
      </div>

      <form onSubmit={claim}>
        {/*
          `aria-label` e não um `<label>` visível: a caixa é compacta de
          propósito, e o que ela precisa é de NOME, não de mais texto na tela.
          Placeholder não serve de rótulo — ele desaparece no primeiro
          caractere digitado, e o leitor de tela anuncia "campo de edição" sem
          dizer de quê. `autoComplete` para o gerenciador de senhas saber o
          que oferecer.
        */}
        <input
          type="email" value={email} onChange={e => setEmail(e.target.value)}
          aria-label={label('Seu e-mail', 'Your email')}
          autoComplete="email"
          placeholder={label('voce@exemplo.com', 'you@example.com')}
          style={fieldStyle}
        />
        <input
          type="password" value={password} onChange={e => setPassword(e.target.value)}
          aria-label={label('Crie uma senha', 'Create a password')}
          autoComplete="new-password"
          placeholder={label('Senha (mínimo 8 caracteres)', 'Password (at least 8 characters)')}
          style={fieldStyle}
        />

        <label style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start', cursor: 'pointer', marginBottom: '.75rem' }}>
          <input type="checkbox" checked={newsletter} onChange={e => setNewsletter(e.target.checked)} style={{ marginTop: 2, width: 15, height: 15, flexShrink: 0, cursor: 'pointer' }} />
          <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,.55)', lineHeight: 1.45 }}>
            {label(
              'Quero receber dicas de estudo por e-mail. Pode cancelar quando quiser.',
              'Send me study tips by email. You can unsubscribe any time.',
            )}
          </span>
        </label>

        {error && (
          <div style={{ fontSize: 12.5, color: '#ffb4ab', marginBottom: '.6rem', lineHeight: 1.45 }}>{error}</div>
        )}

        <button
          type="submit"
          disabled={!ready || saving}
          /* Este botão mora DENTRO do painel escuro, então ele quer ser
             claro com texto escuro nos dois temas: --on-panel é claro em
             ambos, --surface só no tema claro (no escuro é o próprio
             painel, e o botão desaparecia inteiro). */
          style={{ width: '100%', padding: '.7rem 1rem', background: !ready || saving ? 'rgba(255,255,255,.2)' : 'var(--on-panel)', border: 'none', borderRadius: 9, color: !ready || saving ? 'rgba(255,255,255,.6)' : 'var(--panel)', fontSize: 14, fontWeight: 700, fontFamily: 'inherit', cursor: !ready || saving ? 'default' : 'pointer' }}
        >
          {saving ? label('Criando...', 'Creating...') : label('Criar conta e começar →', 'Create account and start →')}
        </button>
      </form>

      <details style={{ marginTop: '.85rem' }}>
        <summary style={{ fontSize: 12, color: 'rgba(255,255,255,.5)', cursor: 'pointer' }}>
          {label('Prefiro só guardar o link', 'I would rather just keep the link')}
        </summary>
        <div style={{ marginTop: '.6rem' }}>
          <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.5)', lineHeight: 1.5, marginBottom: '.5rem' }}>
            {label(
              'Sem senha, este link é o seu único acesso — se perdê-lo, só o seu professor recupera.',
              'Without a password this link is your only way in — lose it and only your teacher can get you back.',
            )}
          </div>
          <div style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11.5, color: 'var(--on-panel)', background: 'rgba(0,0,0,.25)', border: '1px solid rgba(255,255,255,.15)', borderRadius: 8, padding: '.5rem .65rem', marginBottom: '.5rem', wordBreak: 'break-all' }}>
            {url}
          </div>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
            <button onClick={copy} type="button" style={{ flex: '1 1 auto', padding: '.55rem .9rem', background: 'rgba(255,255,255,.12)', border: '1px solid rgba(255,255,255,.25)', borderRadius: 8, color: 'var(--on-panel)', fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
              {copied ? label('✓ Link copiado', '✓ Link copied') : label('📋 Copiar link', '📋 Copy link')}
            </button>
            <a href={`/learn/${studentId}`} style={{ flex: '1 1 auto', textAlign: 'center', padding: '.55rem .9rem', background: 'rgba(255,255,255,.12)', border: '1px solid rgba(255,255,255,.25)', borderRadius: 8, color: 'var(--on-panel)', textDecoration: 'none', fontSize: 12.5, fontWeight: 600 }}>
              {label('📚 Começar sem conta', '📚 Start without an account')}
            </a>
          </div>
        </div>
      </details>
    </div>
  )
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  padding: '.65rem .8rem',
  marginBottom: '.6rem',
  borderRadius: 9,
  border: '1px solid rgba(255,255,255,.22)',
  background: 'rgba(0,0,0,.22)',
  color: 'var(--on-panel)',
  fontFamily: 'inherit',
 
}
