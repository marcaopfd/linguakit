'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { LinhaDeOrigem } from '@/lib/atribuicao'
import { levelTone } from '@/lib/levels'
import Link from 'next/link'
import { activityColor, lastActive } from '@/lib/last-active'
import { POR_PAGINA, TEXTO_DO_SELO, type CursoDoFiltro, type PlanoDoFiltro, type SeloDoPlano } from '@/lib/painel'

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
  plan?: string | null
  planStatus?: string | null
  renewsAt?: string | null
  /** Calculado no servidor pela mesma régua do produto. Ver lib/painel.ts. */
  selo?: SeloDoPlano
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


/**
 * A cor de cada selo de plano.
 *
 * Assinante em verde, vencido em dourado — e não em vermelho. Vencido não é
 * erro: é a pessoa que já pagou uma vez, que é quem vale mais a pena chamar de
 * volta. Vermelho me faria ler a lista como problema em vez de como fila.
 */
const COR_DO_SELO: Record<SeloDoPlano, { bg: string; fg: string }> = {
  pago: { bg: 'var(--ok-bg)', fg: 'var(--ok-ink)' },
  vencido: { bg: 'var(--gold-light)', fg: 'var(--note-ink)' },
  pausado: { bg: 'var(--paper)', fg: 'var(--ink2)' },
  gratis: { bg: 'var(--paper)', fg: 'var(--ink3)' },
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

  // O que o professor digitou, e o que já foi ao servidor. São dois estados
  // porque buscar a cada tecla faria uma consulta por letra.
  const [digitado, setDigitado] = useState('')
  const [busca, setBusca] = useState('')
  const [curso, setCurso] = useState<CursoDoFiltro | ''>('')
  const [plano, setPlano] = useState<PlanoDoFiltro | ''>('')
  const [pagina, setPagina] = useState(1)
  const [total, setTotal] = useState(0)
  const [paginas, setPaginas] = useState(1)

  // A lista da newsletter vem inteira e à parte: a tela só tem uma página de
  // alunos, e copiar "os inscritos desta página" seria copiar a lista errada
  // sem dar nenhum sinal.
  const [inscritos, setInscritos] = useState<string[]>([])

  useEffect(() => {
    const t = setTimeout(() => { setBusca(digitado); setPagina(1) }, 350)
    return () => clearTimeout(t)
  }, [digitado])

  async function copySubscribers() {
    const list = inscritos.join(', ')
    try {
      await navigator.clipboard.writeText(list)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copie os e-mails:', list)
    }
  }

  const fetchStudents = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true)
    const q = new URLSearchParams({ page: String(pagina), limit: String(POR_PAGINA) })
    if (busca) q.set('q', busca)
    if (curso) q.set('curso', curso)
    if (plano) q.set('plano', plano)
    try {
      const r = await fetch(`/api/results?${q}`)
      const data = await r.json()
      setStudents(data.students ?? [])
      setTotal(data.total ?? 0)
      setPaginas(data.paginas ?? 1)
      setLastUpdated(new Date())
      setError('')
    } catch {
      setError('Could not load students.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [pagina, busca, curso, plano])

  // Uma referência para o relógio não precisar reiniciar a cada filtro novo:
  // sem ela, cada tecla da busca remontaria o intervalo de 30 segundos.
  const buscarAgora = useRef(fetchStudents)
  buscarAgora.current = fetchStudents

  useEffect(() => { void fetchStudents() }, [fetchStudents])

  useEffect(() => {
    const interval = setInterval(() => void buscarAgora.current(), 30_000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    fetch('/api/results?emails=newsletter')
      .then(r => (r.ok ? r.json() : { emails: [] }))
      .then(d => setInscritos(d.emails ?? []))
      .catch(() => {})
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
            {/* O total vem do servidor: `students.length` passou a ser quantos
                cabem numa página, e o cabeçalho seria "50 alunos" para sempre. */}
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,.5)' }}>
              {total} aluno{total !== 1 ? 's' : ''}
              {(busca || curso || plano) ? ' no filtro' : ''}
              {paginas > 1 && <span> · página {pagina} de {paginas}</span>}
              {lastUpdated && <span> · {lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>}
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

      {/* Busca e filtros.

          Vão ao servidor, não à lista carregada: filtrar na memória filtraria
          só a página, e "2 assinantes" numa lista de 50 de 900 é uma resposta
          errada que parece certa. */}
      <div style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)', padding: '.7rem 1.5rem', display: 'flex', gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          value={digitado}
          onChange={e => setDigitado(e.target.value)}
          placeholder="Buscar por nome ou e-mail"
          aria-label="Buscar aluno por nome ou e-mail"
          // Sem fontSize de propósito: a regra de estilos.css dá 16px a todo
          // campo, e abaixo disso o Safari do iPhone amplia a página inteira
          // quando o dedo entra no campo. Há teste para isso.
          style={{ flex: '1 1 240px', minHeight: 38, padding: '.4rem .7rem', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--paper)', color: 'var(--ink)', fontFamily: 'inherit' }}
        />
        <select
          value={curso}
          onChange={e => { setCurso(e.target.value as CursoDoFiltro | ''); setPagina(1) }}
          aria-label="Filtrar por curso"
          style={seletor}
        >
          <option value="">Todos os cursos</option>
          <option value="en">Inglês</option>
          <option value="pt">Português</option>
        </select>
        <select
          value={plano}
          onChange={e => { setPlano(e.target.value as PlanoDoFiltro | ''); setPagina(1) }}
          aria-label="Filtrar por plano"
          style={seletor}
        >
          <option value="">Todos os planos</option>
          <option value="pago">Assinantes</option>
          <option value="free">Sem assinatura</option>
        </select>
        {(digitado || curso || plano) && (
          <button
            type="button"
            onClick={() => { setDigitado(''); setCurso(''); setPlano(''); setPagina(1) }}
            style={{ minHeight: 38, padding: '.4rem .8rem', borderRadius: 9, border: '1px solid var(--border)', background: 'none', color: 'var(--ink3)', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}
          >
            Limpar
          </button>
        )}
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
          Cadastro de aluno · <strong>{inscritos.length}</strong> {inscritos.length === 1 ? 'inscrito' : 'inscritos'} na newsletter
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
          disabled={inscritos.length === 0}
          style={{ fontSize: 13, fontWeight: 600, color: inscritos.length ? 'var(--ink)' : 'var(--ink3)', padding: '.35rem .75rem', background: 'var(--surface)', border: '1px solid #cfe0f2', borderRadius: 8, fontFamily: 'inherit', cursor: inscritos.length ? 'pointer' : 'default' }}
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
          {/* O texto diz o que o produto faz HOJE.

              Ele dizia "quando essa pessoa se cadastrar com o mesmo e-mail, o
              plano entra sozinho". Entrava — para qualquer um que digitasse o
              e-mail. O portão de lib/pagamento.ts fechou isso: o pagamento sem
              dono entra com a prova (o link do e-mail da compra) ou pela minha
              mão, aqui. Deixar a frase antiga me faria esperar sentado por algo
              que não acontece mais. */}
          <div style={{ fontSize: 12, color: 'var(--note-ink)', lineHeight: 1.5, marginBottom: '.5rem' }}>
            Alguém pagou com um e-mail que não tem conta aqui. Pelo link do e-mail
            da compra, que vale 30 dias, a pessoa resolve sozinha — criando conta
            ou entrando na que já tem. Se ela perdeu o e-mail ou usou outro
            endereço na conta, confirme com ela quem é e ligue as duas pontas
            abaixo: o plano entra na hora e o aviso sai desta lista.
          </div>
          <div style={{ display: 'grid', gap: '.4rem' }}>
            {orfaos.map(o => (
              <LinhaDeOrfao
                key={o.id}
                aviso={o}
                onLigado={() => {
                  setOrfaos(l => l.filter(x => x.id !== o.id))
                  void fetchStudents()
                }}
              />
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

        {paginas > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.6rem', marginTop: '1.25rem' }}>
            <button
              type="button"
              onClick={() => setPagina(n => Math.max(1, n - 1))}
              disabled={pagina <= 1}
              style={botaoDePagina(pagina <= 1)}
            >
              ← Anteriores
            </button>
            <span style={{ fontSize: 13, color: 'var(--ink3)' }}>
              {pagina} de {paginas}
            </span>
            <button
              type="button"
              onClick={() => setPagina(n => Math.min(paginas, n + 1))}
              disabled={pagina >= paginas}
              style={botaoDePagina(pagina >= paginas)}
            >
              Próximos →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Uma linha da lista de pagamentos sem dono, com o campo que a liga a um aluno.
 *
 * O campo aceita e-mail OU id porque são os dois jeitos que eu tenho de
 * identificar a pessoa: o e-mail é o que aparece na conversa com ela, e o id é
 * o que eu copio da lista quando o e-mail não ajuda (duas contas da mesma
 * família, por exemplo).
 *
 * Confirma antes de mandar, e diz o que vai acontecer, porque isto libera um
 * plano pago numa conta — a coisa mais parecida com dinheiro que esta tela faz.
 */
function LinhaDeOrfao({ aviso, onLigado }: { aviso: PagamentoOrfao; onLigado: () => void }) {
  const [alvo, setAlvo] = useState('')
  const [indo, setIndo] = useState(false)
  const [recado, setRecado] = useState('')

  async function vincular() {
    if (!alvo.trim()) return
    if (!confirm(`Ligar o pagamento de ${aviso.email} (${aviso.plan}) à conta "${alvo.trim()}"?\n\nO plano é liberado na hora e o aluno recebe o e-mail de acesso.`)) return
    setIndo(true)
    setRecado('')
    try {
      const res = await fetch('/api/pagamentos/vincular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avisoId: aviso.id, aluno: alvo.trim() }),
      })
      const dados = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(dados.error ?? 'Não deu para vincular.')
      setRecado(`Ligado a ${dados.aluno?.nome ?? 'o aluno'} — plano ${dados.plano}.`)
      setTimeout(onLigado, 1200)
    } catch (e) {
      setRecado(e instanceof Error ? e.message : 'Não deu para vincular.')
      setIndo(false)
    }
  }

  return (
    <div style={{ fontSize: 12.5, color: 'var(--ink2)', background: 'var(--surface)', border: '1px solid #e8d48a', borderRadius: 8, padding: '.5rem .6rem' }}>
      <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
        <strong style={{ color: 'var(--ink)' }}>{aviso.email}</strong>
        <span>{aviso.plan} · {aviso.status}</span>
        <span style={{ color: 'var(--ink3)' }}>{aviso.event}</span>
        <span style={{ color: 'var(--ink3)', marginLeft: 'auto' }}>
          {new Date(aviso.createdAt).toLocaleDateString('pt-BR')}
        </span>
      </div>
      <div style={{ display: 'flex', gap: '.4rem', marginTop: '.45rem', flexWrap: 'wrap' }}>
        <input
          value={alvo}
          onChange={e => setAlvo(e.target.value)}
          placeholder="e-mail ou id do aluno que pagou"
          aria-label={`Aluno que recebe o pagamento de ${aviso.email}`}
          disabled={indo}
          // Ver o campo de busca acima: tamanho no inline ganha da regra dos
          // 16px e devolve o zoom do iOS.
          style={{ flex: '1 1 200px', minHeight: 36, padding: '.35rem .6rem', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--paper)', color: 'var(--ink)', fontFamily: 'inherit' }}
        />
        <button
          type="button"
          onClick={vincular}
          disabled={indo || !alvo.trim()}
          style={{ minHeight: 36, padding: '.35rem .8rem', borderRadius: 8, border: 'none', background: indo || !alvo.trim() ? 'var(--border)' : 'var(--panel)', color: indo || !alvo.trim() ? 'var(--ink3)' : 'var(--on-panel)', fontSize: 13, fontWeight: 700, fontFamily: 'inherit', cursor: indo || !alvo.trim() ? 'default' : 'pointer' }}
        >
          {indo ? '...' : 'Vincular'}
        </button>
      </div>
      {recado && <div style={{ marginTop: '.35rem', color: 'var(--note-ink)' }}>{recado}</div>}
    </div>
  )
}

/** Os dois seletores do filtro. Sem fontSize, pela mesma razão dos campos. */
const seletor = {
  minHeight: 38, padding: '.4rem .6rem', borderRadius: 9,
  border: '1px solid var(--border)', background: 'var(--paper)',
  color: 'var(--ink)', fontFamily: 'inherit',
}

function botaoDePagina(desligado: boolean) {
  return {
    minHeight: 40, padding: '.45rem .9rem', borderRadius: 999,
    border: '1px solid var(--border)',
    background: desligado ? 'var(--paper)' : 'var(--surface)',
    color: desligado ? 'var(--ink3)' : 'var(--ink)',
    fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
    cursor: desligado ? 'default' : 'pointer',
  }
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
            {/* O selo de plano. Vem decidido do servidor pela mesma régua de
                `assinaturaValendo`, para a tela não ter a sua própria. */}
            {s.selo && s.selo !== 'gratis' && (
              <span
                title={s.renewsAt ? `${s.plan} · renova/venceu em ${new Date(s.renewsAt).toLocaleDateString('pt-BR')}` : String(s.plan)}
                style={{ fontSize: 11, padding: '.15rem .45rem', borderRadius: 5, background: COR_DO_SELO[s.selo].bg, color: COR_DO_SELO[s.selo].fg, fontWeight: 600 }}
              >
                {s.selo === 'pago' ? '★ ' : ''}{TEXTO_DO_SELO[s.selo]}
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
        </div>
      )}

      {/* Os dois links, para TODO aluno.

          Eles moravam dentro do `{r && …}` que desenha as barras de habilidade
          do teste de nivelamento — então quem se cadastrou em /cadastro e nunca
          fez o teste não tinha link nenhum: nem o progresso, nem o curso. É
          justamente quem vem da página de vendas. O teste é uma informação a
          mais sobre o aluno; não é o que faz dele um aluno. */}
      <div style={{ borderTop: '1px solid var(--border)', padding: '.7rem 1.25rem', background: 'var(--cream)', display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
        <Link href={`/students/${s.id}`} style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', textDecoration: 'none', padding: '.3rem .7rem', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
          📊 Ver progresso
        </Link>
        <Link href={`/learn/${s.id}`} target="_blank" style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink3)', textDecoration: 'none', padding: '.3rem .7rem', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
          🔗 Link do curso
        </Link>
      </div>
    </div>
  )
}
