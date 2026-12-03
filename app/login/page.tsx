'use client'

import { useState, Suspense } from 'react'
import { destinoSeguro } from '@/lib/destino'
import { useSearchParams, useRouter } from 'next/navigation'

function LoginForm() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  const from = destinoSeguro(searchParams.get('from'))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    // Esta tela é o painel, e fica em inglês — é a única da casa que fica.
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (res.ok) {
        router.push(from)
      } else {
        setError('Wrong password.')
        setLoading(false)
      }
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cream)', padding: '2rem' }}>
      <div style={{ width: '100%', maxWidth: 360 }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ fontSize: 40, marginBottom: '.75rem' }}>🇧🇷</div>
          <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 26, fontWeight: 700, marginBottom: '.25rem' }}>LinguaKit</h1>
          <p style={{ fontSize: 13, color: 'var(--ink3)' }}>Teacher access</p>
        </div>

        <form onSubmit={handleSubmit} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '1.75rem' }}>
          <label style={{ display: 'block' }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: '.4rem' }}>Password</span>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Enter password"
            autoFocus
            style={{ width: '100%', border: `1.5px solid ${error ? 'var(--red)' : 'var(--border)'}`, borderRadius: 10, padding: '.75rem .9rem', fontFamily: 'inherit', background: 'var(--surface)', marginBottom: '.75rem' }}
          />
          </label>
          {error && <div style={{ fontSize: 13, color: 'var(--red)', marginBottom: '.75rem' }}>{error}</div>}
          <button
            type="submit"
            disabled={loading || !password}
            style={{ width: '100%', background: loading || !password ? 'var(--border)' : 'var(--panel)', color: loading || !password ? 'var(--ink3)' : 'var(--on-panel)', border: 'none', borderRadius: 10, padding: '.85rem', fontSize: 15, fontWeight: 600, cursor: loading || !password ? 'default' : 'pointer', fontFamily: 'inherit' }}
          >
            {loading ? 'Entering...' : 'Enter →'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
