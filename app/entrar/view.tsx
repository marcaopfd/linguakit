'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'

/**
 * Entrar — e, quando foi daí que a pessoa veio, seguir para o plano.
 *
 * O `?next=assinar` vem de /cadastro, que por sua vez o recebe da home e da
 * página de vendas. O caminho que ele conserta é este: a pessoa clica em
 * "Assinar", cai no cadastro, descobre que já tem conta, clica em "Entrar" —
 * e, antes disto, desembarcava na primeira lição, a quilômetros da tela de
 * planos que ela tinha pedido duas vezes.
 */
function StudentLoginInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const paraOPlano = searchParams.get('next') === 'assinar'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    // Internet caindo no meio, servidor devolvendo página de erro em vez de
    // JSON: sem este try o fetch (ou o .json()) estourava sem ninguém pegar,
    // e a pessoa ficava olhando um botão "Entrando..." que nunca voltava.
    try {
      const res = await fetch('/api/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json().catch(() => ({} as { studentId?: string, error?: string }))

      if (res.ok && data.studentId) {
        router.push(paraOPlano ? `/learn/${data.studentId}/assinar` : `/learn/${data.studentId}`)
      } else {
        setError(data.error ?? 'Não foi possível entrar.')
        setLoading(false)
      }
    } catch {
      setError('Não deu para falar com o servidor. Veja sua conexão e tente de novo.')
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)', padding: '2rem 1.5rem' }}>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 28, fontWeight: 700, marginBottom: '.3rem' }}>
            Entrar
          </h1>
          <p style={{ fontSize: 13, color: 'var(--ink3)' }}>
            {paraOPlano ? 'Entre e você cai direto na tela do plano.' : 'Continue de onde você parou.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '1.6rem' }}>
          <label style={{ display: 'block' }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: '.4rem' }}>E-mail</span>
          <input
            type="email" value={email} onChange={e => setEmail(e.target.value)}
            placeholder="voce@exemplo.com" autoFocus
            style={{ width: '100%', border: '1.5px solid var(--border)', borderRadius: 10, padding: '.7rem .85rem', fontFamily: 'inherit', background: 'var(--surface)', marginBottom: '.9rem' }}
          />

          </label>
          <label style={{ display: 'block' }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: '.4rem' }}>Senha</span>
          <input
            type="password" value={password} onChange={e => setPassword(e.target.value)}
            placeholder="••••••••"
            style={{ width: '100%', border: `1.5px solid ${error ? 'var(--red)' : 'var(--border)'}`, borderRadius: 10, padding: '.7rem .85rem', fontFamily: 'inherit', background: 'var(--surface)', marginBottom: '.9rem' }}
          />
          </label>

          {error && (
            <div style={{ fontSize: 13, color: 'var(--red)', marginBottom: '.85rem', background: 'var(--bad-bg)', border: '1px solid #f5c6c2', borderRadius: 8, padding: '.6rem .8rem' }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !email || !password}
            style={{
              width: '100%', padding: '.85rem', borderRadius: 10, border: 'none', fontSize: 15, fontWeight: 600,
              fontFamily: 'inherit',
              color: loading || !email || !password ? 'var(--ink3)' : 'var(--on-panel)',
              background: loading || !email || !password ? 'var(--border)' : 'var(--panel)',
              cursor: loading || !email || !password ? 'default' : 'pointer',
            }}
          >
            {loading ? 'Entrando...' : 'Entrar →'}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--ink3)', marginTop: '1.1rem' }}>
          <Link href="/recuperar" style={{ color: 'var(--ink)', fontWeight: 600, display: 'inline-block', padding: '.85rem .35rem', margin: '-.85rem -.35rem' }}>
            Esqueci minha senha
          </Link>
        </p>

        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--ink3)', marginTop: '.2rem' }}>
          Ainda não tem conta? <Link href={paraOPlano ? '/cadastro?next=assinar&course=en' : '/cadastro'} style={{ color: 'var(--ink)', fontWeight: 600, display: 'inline-block', padding: '.85rem .35rem', margin: '-.85rem -.35rem' }}>Cadastre-se</Link>
        </p>
      </div>
    </div>
  )
}

export default function EntrarView() {
  return (
    <Suspense>
      <StudentLoginInner />
    </Suspense>
  )
}
