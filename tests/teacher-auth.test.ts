import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import {
  DURACAO_DA_SESSAO,
  emitirSessaoDeProfessor,
  igualEmTempoConstante,
  isTeacher,
  requireTeacher,
  sessaoDeProfessorValida,
} from '@/lib/auth'

const SECRET = 'teacher-secret-for-tests'

function request(cookie?: string) {
  const headers = new Headers()
  if (cookie !== undefined) headers.set('cookie', cookie)
  return new NextRequest('http://localhost/api/results', { headers })
}

beforeEach(() => { process.env.SESSION_SECRET = SECRET })
afterEach(() => { delete process.env.SESSION_SECRET })

describe('o cookie não é mais o segredo', () => {
  /**
   * O bug que isto fecha: `lk_session` guardava o `SESSION_SECRET` em texto
   * puro. Quem lesse o cookie uma vez — um backup, um log, uma extensão, o
   * XSS que existia em /duvidas — levava a chave do servidor, e não uma
   * credencial que se possa revogar.
   */
  it('o segredo cru no cookie não vale mais nada', async () => {
    await expect(isTeacher(request(`lk_session=${SECRET}`))).resolves.toBe(false)
  })

  it('o token emitido não contém o segredo em lugar nenhum', async () => {
    const token = await emitirSessaoDeProfessor(SECRET)
    expect(token).not.toContain(SECRET)
  })

  it('o token emitido entra', async () => {
    const token = await emitirSessaoDeProfessor(SECRET)
    await expect(isTeacher(request(`lk_session=${token}`))).resolves.toBe(true)
  })
})

describe('a assinatura', () => {
  it('recusa um token de outra chave', async () => {
    const deOutro = await emitirSessaoDeProfessor('outro-segredo-qualquer')
    await expect(sessaoDeProfessorValida(deOutro, SECRET)).resolves.toBe(false)
  })

  it('recusa um vencimento esticado à mão', async () => {
    // O ataque óbvio contra um token legível: pegar o seu, trocar a data por
    // uma de 2099 e mandar de volta. A assinatura cobre a data.
    const token = await emitirSessaoDeProfessor(SECRET)
    const [, , assinatura] = token.split('.')
    const forjado = `teacher.${Date.now() + 10 * 365 * 864e5}.${assinatura}`
    await expect(sessaoDeProfessorValida(forjado, SECRET)).resolves.toBe(false)
  })

  it('recusa lixo, formato errado e vazio', async () => {
    for (const t of ['', 'nope', 'teacher', 'teacher.123', 'teacher.abc.xyz', 'a.b.c.d']) {
      await expect(sessaoDeProfessorValida(t, SECRET)).resolves.toBe(false)
    }
  })
})

describe('o vencimento', () => {
  it('vale hoje e não vale depois do prazo', async () => {
    const agora = Date.UTC(2026, 0, 1)
    const token = await emitirSessaoDeProfessor(SECRET, agora)
    await expect(sessaoDeProfessorValida(token, SECRET, agora + 1000)).resolves.toBe(true)
    // Um cookie copiado e reenviado com curl valia para sempre: o `maxAge` é
    // instrução para o navegador, não para nós.
    await expect(sessaoDeProfessorValida(token, SECRET, agora + DURACAO_DA_SESSAO + 1)).resolves.toBe(false)
  })
})

describe('igualEmTempoConstante', () => {
  it('diz sim para iguais e não para diferentes', () => {
    expect(igualEmTempoConstante('abc', 'abc')).toBe(true)
    expect(igualEmTempoConstante('abc', 'abd')).toBe(false)
    expect(igualEmTempoConstante('abc', 'ab')).toBe(false)
    expect(igualEmTempoConstante('', '')).toBe(true)
  })
})

describe('isTeacher', () => {
  it('rejects a wrong value, an empty one and no cookie at all', async () => {
    await expect(isTeacher(request('lk_session=nope'))).resolves.toBe(false)
    await expect(isTeacher(request('lk_session='))).resolves.toBe(false)
    await expect(isTeacher(request())).resolves.toBe(false)
  })

  it('rejects a different cookie carrying a valid token', async () => {
    const token = await emitirSessaoDeProfessor(SECRET)
    await expect(isTeacher(request(`lk_student=${token}`))).resolves.toBe(false)
  })

  /**
   * The original bug: the check was `session === process.env.SESSION_SECRET`.
   * With the variable unset, both sides were undefined on a request with no
   * cookie, so every visitor passed as the teacher. Deploying without the env
   * var set would have opened the whole panel.
   */
  it('denies everyone when SESSION_SECRET is unset', async () => {
    const token = await emitirSessaoDeProfessor(SECRET)
    delete process.env.SESSION_SECRET
    await expect(isTeacher(request())).resolves.toBe(false)
    await expect(isTeacher(request('lk_session='))).resolves.toBe(false)
    await expect(isTeacher(request('lk_session=undefined'))).resolves.toBe(false)
    await expect(isTeacher(request(`lk_session=${token}`))).resolves.toBe(false)
  })
})

describe('requireTeacher', () => {
  it('returns null — meaning "carry on" — for an authenticated teacher', async () => {
    const token = await emitirSessaoDeProfessor(SECRET)
    await expect(requireTeacher(request(`lk_session=${token}`))).resolves.toBeNull()
  })

  it('returns a 401 response for anyone else', async () => {
    const denied = await requireTeacher(request('lk_session=nope'))
    expect(denied).not.toBeNull()
    expect(denied!.status).toBe(401)
    await expect(denied!.json()).resolves.toEqual({ error: 'Unauthorized' })
  })

  it('returns a 401 when SESSION_SECRET is unset', async () => {
    delete process.env.SESSION_SECRET
    expect((await requireTeacher(request()))?.status).toBe(401)
  })
})

describe('o corpo do pedido de login', () => {
  /*
   * `const { password } = await req.json()` lançava daqui sem ninguém pegar,
   * e a rota devolvia 500: um erro de SERVIDOR para um pedido malformado.
   * Chamado de verdade, e não lido como texto — esta rota não toca o banco.
   */
  it('responde 400 quando o corpo não é JSON, e não 500', async () => {
    const { POST } = await import('@/app/api/login/route')
    const res = await POST(new NextRequest('http://localhost/api/login', {
      method: 'POST',
      body: 'isso-nao-e-json',
    }))
    expect(res.status).toBe(400)
  })
})
