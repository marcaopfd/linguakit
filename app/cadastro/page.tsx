'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { CodigoDeRecuperacao } from '@/components/CodigoDeRecuperacao'
import { useRouter, useSearchParams } from 'next/navigation'
import { origemGuardada } from '@/components/GuardaAOrigem'
import { avisarPixel } from '@/components/PixelDoMeta'
import { emailParaMostrar } from '@/lib/compra-no-navegador'

const COURSES = [
  { id: 'pt' as const, flag: '🇧🇷', title: 'Português', sub: 'Para quem fala inglês', accent: 'var(--lvl-a1-ink)' },
  { id: 'en' as const, flag: '🇺🇸', title: 'Inglês', sub: 'Para quem fala português', accent: 'var(--lvl-a2-ink)' },
]

/**
 * Criar a conta — e, quando foi daí que a pessoa veio, seguir para o plano.
 *
 * A home oferece "Assinar agora", e o checkout da Kiwify precisa do e-mail da
 * conta: é por ele, e só por ele, que o aviso de compra acha o aluno. Então
 * não há como mandar alguém de fora direto para o pagamento — a conta vem
 * primeiro, obrigatoriamente. O `?next=assinar` existe para que essa volta
 * não pareça um desvio: quem clicou em assinar cai na tela de planos, e não
 * na primeira lição.
 */
function SignupPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const paraOPlano = searchParams.get('next') === 'assinar'
  const depoisDaConta = (id: string) => paraOPlano ? `/learn/${id}/assinar` : `/learn/${id}`
  /**
   * Quem chegou por "recebi o seu pagamento, falta criar a conta".
   *
   * O token traz o e-mail da compra. O campo nasce preenchido e travado, por
   * um motivo só: um caractere diferente aqui e o pagamento guardado deixa de
   * encontrar a conta que está nascendo para recebê-lo. Quem decide de verdade
   * é o servidor, que usa o e-mail de DENTRO do token — ver lib/compra.ts.
   */
  const convite = searchParams.get('compra')
  const emailDaCompra = emailParaMostrar(convite)
  const [name, setName] = useState('')
  const [email, setEmail] = useState(emailDaCompra ?? '')
  const [password, setPassword] = useState('')
  /**
   * O curso que a pessoa já escolheu lá fora, sem ter que escolher de novo.
   *
   * A home e a página de vendas são as duas em português e vendem o curso de
   * INGLÊS. Quem vinha de lá caía aqui com os dois cartões apagados e tinha
   * que dizer outra vez o que já tinha dito ao clicar — e, pior, podia errar
   * e criar a conta no curso de português por distração.
   *
   * Só `pt` e `en` entram: qualquer outro valor na URL é ignorado e a tela
   * volta a pedir a escolha, em vez de inventar um curso.
   */
  const doLink = searchParams.get('course')
  const [course, setCourse] = useState<'pt' | 'en' | null>(
    doLink === 'pt' || doLink === 'en' ? doLink : null,
  )
  const [newsletter, setNewsletter] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // Quando a conta nasce, o código de recuperação aparece uma vez — e a
  // pessoa só entra no curso depois de ver essa tela. Mandar direto para a
  // aula faria o código passar despercebido justamente em quem mais vai
  // precisar dele.
  const [codigo, setCodigo] = useState<string | null>(null)
  const [criado, setCriado] = useState<string | null>(null)
  /**
   * O convite caiu numa conta que já existia, e o plano entrou nela.
   *
   * `null` é "não passou por aqui". Um objeto com `plano: null` é o caso em
   * que o aviso guardado não liberava nada — um reembolso esperando, por
   * exemplo: a tela manda entrar sem prometer plano nenhum.
   */
  const [jaTinha, setJaTinha] = useState<{ plano: string | null } | null>(null)

  const ready = name.trim() && email.trim() && password.length >= 8 && course

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!ready) return
    setLoading(true)
    setError('')

    // A conta é o primeiro passo de todo mundo: se o pedido morre na rede,
    // a pessoa tem de saber que pode tentar outra vez, e não ficar presa
    // num botão girando.
    try {
      const res = await fetch('/api/student/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, course, newsletter, origem: origemGuardada(), compra: convite }),
      })
      const data = await res.json().catch(() => ({} as {
        studentId?: string, codigo?: string, error?: string,
        jaTinhaConta?: boolean, plano?: string | null,
      }))

      /**
       * O CONVITE CHEGOU NUMA CONTA QUE JÁ EXISTE.
       *
       * Era um 409 e um beco: "já existe uma conta com esse e-mail", e o
       * pagamento ficava guardado para sempre. Agora o servidor põe o plano
       * nessa conta — o token é a prova de que esta pessoa esteve na caixa
       * daquele e-mail — e só falta ela entrar com a senha que já tem. Não
       * abrimos sessão: essa senha não passa por aqui.
       */
      if (res.ok && data.jaTinhaConta) {
        setJaTinha({ plano: data.plano ?? null })
        setLoading(false)
        return
      }

      if (res.ok && data.studentId) {
        // O evento que o anúncio vai otimizar. Com R$ 30 por dia não dá para
        // mirar em compra: a R$ 149 o anual seriam poucas vendas no mês, e o
        // Meta precisa de dezenas de eventos por semana para sair da fase de
        // aprendizado. Cadastro grátis é barato, frequente e acontece aqui.
        avisarPixel('CompleteRegistration', `Conta criada — curso de ${course === 'en' ? 'inglês' : 'português'}`)
        setCriado(data.studentId)
        if (data.codigo) setCodigo(data.codigo)
        else router.push(depoisDaConta(data.studentId))
      } else {
        setError(data.error ?? 'Não foi possível criar a conta.')
        setLoading(false)
      }
    } catch {
      setError('Não deu para falar com o servidor. Veja sua conexão e tente de novo.')
      setLoading(false)
    }
  }

  if (jaTinha) {
    return (
      <div style={{ minHeight: '100dvh', background: 'var(--cream)', padding: '2rem 1.5rem 4rem' }}>
        <div style={{ maxWidth: 420, margin: '0 auto', textAlign: 'center' }}>
          <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 26, fontWeight: 700, marginBottom: '.4rem' }}>
            {jaTinha.plano ? 'O plano entrou na sua conta' : 'Você já tem conta com esse e-mail'}
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--ink3)', lineHeight: 1.6 }}>
            {jaTinha.plano
              ? 'Essa conta já existia, e o seu pagamento acabou de ser aplicado nela. Agora é só entrar com a senha que você escolheu quando a criou.'
              : 'Essa conta já existia. Entre com a senha que você escolheu quando a criou — se não lembrar, o código de recuperação abre a porta.'}
          </p>
          <Link
            href="/entrar"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: '100%', minHeight: 50, marginTop: '1.25rem', borderRadius: 999,
              background: 'var(--accent)', color: 'var(--on-accent)', textDecoration: 'none',
              fontSize: 15, fontWeight: 700,
            }}
          >
            Entrar na minha conta →
          </Link>
        </div>
      </div>
    )
  }

  if (codigo && criado) {
    return (
      <div style={{ minHeight: '100dvh', background: 'var(--cream)', padding: '2rem 1.5rem 4rem' }}>
        <div style={{ maxWidth: 420, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
            <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 26, fontWeight: 700, marginBottom: '.3rem' }}>
              Conta criada
            </h1>
            <p style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.5 }}>
              Falta uma coisa só, e ela leva dez segundos.
            </p>
          </div>

          <CodigoDeRecuperacao codigo={codigo} />

          <button
            onClick={() => router.push(depoisDaConta(criado))}
            style={{
              width: '100%', minHeight: 50, marginTop: '1rem', borderRadius: 999, border: 'none',
              background: 'var(--accent)', color: 'var(--on-accent)',
              fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
            }}
          >
            {paraOPlano ? 'Guardei. Ver o plano →' : 'Guardei. Começar o curso →'}
          </button>
          <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--ink3)', marginTop: '.7rem', lineHeight: 1.5 }}>
            Você pode gerar outro código quando quiser, em Minha conta.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--cream)', padding: '2rem 1.5rem 4rem' }}>
      <div style={{ maxWidth: 420, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <h1 style={{ fontFamily: 'var(--font-display), Bricolage Grotesque, sans-serif', fontSize: 28, fontWeight: 700, marginBottom: '.3rem' }}>
            Criar minha conta
          </h1>
          <p style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.5 }}>
            {emailDaCompra
              ? 'O seu pagamento está aqui esperando. Criada a conta, o plano entra nela sozinho.'
              : paraOPlano
                ? 'A conta vem primeiro: é pelo e-mail dela que a sua assinatura é reconhecida.'
                : 'Acesso ao material do curso, do seu jeito e no seu ritmo.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '1.5rem' }}>
          <Field label="Nome">
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Como você quer ser chamado" autoFocus style={inputStyle()} />
          </Field>

          <Field
            label="E-mail"
            hint={emailDaCompra ? 'O e-mail da sua compra. Deixe como está para o plano encontrar a conta.' : undefined}
          >
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              readOnly={Boolean(emailDaCompra)}
              style={{ ...inputStyle(), ...(emailDaCompra ? { background: 'var(--paper)', color: 'var(--ink2)' } : null) }}
            />
          </Field>

          <Field label="Senha" hint="Mínimo de 8 caracteres">
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" style={inputStyle(password.length > 0 && password.length < 8)} />
          </Field>

          <div style={{ marginBottom: '1.1rem' }}>
            <label style={labelStyle}>Qual curso você quer fazer?</label>
            <div style={{ display: 'flex', gap: '.6rem' }}>
              {COURSES.map(c => {
                const active = course === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    /* Dois botões que são uma escolha: sem aria-pressed, o
                       leitor de tela anuncia "Inglês, botão" nos dois e não
                       diz qual está marcado. */
                    aria-pressed={active}
                    onClick={() => setCourse(c.id)}
                    style={{
                      flex: 1, padding: '.85rem .6rem', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit',
                      textAlign: 'center', background: active ? 'var(--surface)' : 'var(--paper)',
                      border: `1.5px solid ${active ? c.accent : 'var(--border)'}`,
                      /* `${c.accent}22` não é cor: c.accent é `var(--lvl-a1-ink)`,
                         e "var(--x)22" é valor inválido — a sombra inteira era
                         descartada e o cartão escolhido não tinha realce
                         nenhum além da borda de 1,5px. color-mix faz o que o
                         "22" queria fazer. */
                      boxShadow: active ? `0 0 0 3px color-mix(in srgb, ${c.accent} 13%, transparent)` : 'none',
                    }}
                  >
                    <div style={{ fontSize: 24, marginBottom: '.25rem' }}>{c.flag}</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: active ? c.accent : 'var(--ink)' }}>{c.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink3)', marginTop: 1 }}>{c.sub}</div>
                  </button>
                )
              })}
            </div>
          </div>

          <label style={{ display: 'flex', gap: '.6rem', alignItems: 'flex-start', cursor: 'pointer', background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, padding: '.7rem .85rem', marginBottom: '1.1rem' }}>
            <input type="checkbox" checked={newsletter} onChange={e => setNewsletter(e.target.checked)} style={{ marginTop: 2, width: 16, height: 16, flexShrink: 0, cursor: 'pointer' }} />
            <span style={{ fontSize: 12.5, color: 'var(--ink2)', lineHeight: 1.5 }}>
              Quero receber dicas de estudo e novidades do curso por e-mail. Você pode cancelar quando quiser.
            </span>
          </label>

          {error && (
            <div style={{ fontSize: 13, color: 'var(--red)', marginBottom: '.85rem', background: 'var(--bad-bg)', border: '1px solid #f5c6c2', borderRadius: 8, padding: '.6rem .8rem' }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={!ready || loading}
            style={{
              width: '100%', padding: '.9rem', borderRadius: 10, border: 'none', fontSize: 15, fontWeight: 600,
              fontFamily: 'inherit',
              color: !ready || loading ? 'var(--ink3)' : 'var(--on-panel)',
              background: !ready || loading ? 'var(--border)' : 'var(--panel)',
              cursor: !ready || loading ? 'default' : 'pointer',
            }}
          >
            {loading ? 'Criando...' : paraOPlano ? 'Criar conta e ver o plano →' : 'Criar conta e começar →'}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--ink3)', marginTop: '1.1rem' }}>
          Já tem conta? <Link href={paraOPlano ? '/entrar?next=assinar' : '/entrar'} style={{ color: 'var(--ink)', fontWeight: 600, display: 'inline-block', padding: '.85rem .35rem', margin: '-.85rem -.35rem' }}>Entrar</Link>
        </p>
        <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--ink3)', marginTop: '.5rem' }}>
          Não sabe seu nível? <Link href="/test" style={{ color: 'var(--ink3)', textDecoration: 'underline', display: 'inline-block', padding: '.85rem .35rem', margin: '-.85rem -.35rem' }}>Faça o teste de nivelamento</Link>
        </p>
      </div>
    </div>
  )
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 600, marginBottom: '.4rem' }

function inputStyle(invalid = false): React.CSSProperties {
  return {
    width: '100%', border: `1.5px solid ${invalid ? 'var(--red)' : 'var(--border)'}`, borderRadius: 10,
    padding: '.7rem .85rem', fontFamily: 'inherit', background: 'var(--surface)',
  }
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    // The label wraps the field rather than sitting beside it: a <label> that
    // is merely adjacent is not announced with the input and does not focus it
    // when tapped. The text carries its own weight so the input does not
    // inherit it.
    <label style={{ display: 'block', marginBottom: '1rem' }}>
      <span style={labelStyle}>
        {label}
        {hint && <span style={{ fontWeight: 400, color: 'var(--ink3)', marginLeft: '.4rem' }}>· {hint}</span>}
      </span>
      {children}
    </label>
  )
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupPageInner />
    </Suspense>
  )
}
