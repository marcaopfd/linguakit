import { createHmac } from 'crypto'
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createStudentToken,
  PRIMEIRA_GERACAO,
  podeAgirComo,
  sessaoDoToken,
} from '@/lib/student-auth'

/**
 * Trocar a senha tem de derrubar quem estava dentro.
 *
 * O QUE ERA: a sessão do aluno é um token assinado e SEM ESTADO —
 * "<id>.<vencimento>.<assinatura>" — e vale noventa dias. Não existia nada no
 * servidor capaz de dizer "este token não vale mais". Então trocar a senha
 * não fechava porta nenhuma: quem tivesse copiado o cookie — o celular que
 * ficou na mesa, o computador da biblioteca, o print num grupo — seguia
 * entrando por noventa dias. E trocar a senha é, quase sempre, o que a pessoa
 * faz justamente porque desconfia que alguém entrou. Ela fazia o gesto certo
 * e não acontecia nada.
 *
 * O QUE É AGORA: um contador por conta (`Student.sessionVersion`) que entra
 * ASSINADO no token. Quem autoriza compara o número do token com o da coluna;
 * a troca de senha incrementa a coluna e todo cookie emitido antes para de
 * casar.
 */

const SEGREDO = 'test-secret-do-not-use-in-production'

beforeEach(() => { process.env.SESSION_SECRET = SEGREDO })
afterEach(() => { delete process.env.SESSION_SECRET })

/** O token do formato ANTIGO, sem geração, assinado de verdade. */
function tokenAntigo(studentId: string, validoPor = 60_000): string {
  const payload = `${studentId}.${Date.now() + validoPor}`
  const assinatura = createHmac('sha256', SEGREDO).update(payload).digest('base64url')
  return `${payload}.${assinatura}`
}

describe('o token carrega a geração, assinada', () => {
  it('vai e volta com o número', () => {
    const sessao = sessaoDoToken(createStudentToken('aluno-1', 7))
    expect(sessao).toEqual({ studentId: 'aluno-1', geracao: 7 })
  })

  it('mexer na geração quebra a assinatura', () => {
    // É o que impede alguém de simplesmente escrever um número maior no
    // próprio cookie para sobreviver à troca de senha.
    const token = createStudentToken('aluno-1', 1)!
    const [id, venc, , assinatura] = token.split('.')
    expect(sessaoDoToken(`${id}.${venc}.999.${assinatura}`)).toBeNull()
  })

  it('geração que não é número inteiro positivo é recusada', () => {
    for (const ruim of ['abc', '0', '-1', '1.5', '']) {
      const payload = `aluno-1.${Date.now() + 60_000}.${ruim}`
      const assinatura = createHmac('sha256', SEGREDO).update(payload).digest('base64url')
      expect(sessaoDoToken(`${payload}.${assinatura}`), ruim).toBeNull()
    }
  })

  it('token do formato antigo vale como a primeira geração', () => {
    // O ponto é o DEPLOY: ninguém que está estudando hoje pode ser
    // desconectado por esta mudança. A proteção passa a valer da primeira
    // troca de senha em diante, que é quando ela é pedida.
    expect(sessaoDoToken(tokenAntigo('aluno-1')))
      .toEqual({ studentId: 'aluno-1', geracao: PRIMEIRA_GERACAO })
  })
})

describe('a sessão de geração vencida não autoriza nada', () => {
  const comSenha = (geracao: number | null, geracaoAtual: number) => podeAgirComo({
    sessao: geracao === null ? null : { studentId: 'aluno-1', geracao },
    studentId: 'aluno-1',
    temSenha: true,
    geracaoAtual,
  })

  it('cookie de antes da troca de senha deixa de entrar', () => {
    // O caso inteiro: a pessoa trocou a senha, a coluna foi para 2, e o
    // cookie que o invasor copiou carrega 1.
    expect(comSenha(1, 2)).toBe(false)
  })

  it('o cookie emitido depois da troca entra', () => {
    expect(comSenha(2, 2)).toBe(true)
  })

  it('token do formato antigo cai junto na primeira troca de senha', () => {
    expect(comSenha(PRIMEIRA_GERACAO, 1)).toBe(true)
    expect(comSenha(PRIMEIRA_GERACAO, 2)).toBe(false)
  })

  it('geração mais nova que a lida no banco passa, por causa da réplica atrasada', () => {
    // O cookie novo sai na MESMA resposta que incrementa a coluna. Uma leitura
    // atrasada devolveria o número antigo, e com `==` a primeira pessoa
    // expulsa pela troca seria quem acabou de trocar. Geração maior só pode
    // ter saído daqui: ela viaja assinada.
    expect(comSenha(3, 2)).toBe(true)
  })

  it('quem não tem senha continua entrando pelo link, geração à parte', () => {
    // Quem chegou pelo teste de nível não tem conta, e o /learn/<id> é a única
    // credencial que existe. Esta mudança não pode tirar o curso dessa pessoa.
    expect(podeAgirComo({
      sessao: null, studentId: 'aluno-1', temSenha: false, geracaoAtual: 9,
    })).toBe(true)
    expect(podeAgirComo({
      sessao: { studentId: 'aluno-1', geracao: 1 },
      studentId: 'aluno-1', temSenha: false, geracaoAtual: 9,
    })).toBe(true)
  })
})

const raiz = process.cwd()
const ler = (f: string) => readFileSync(join(raiz, f), 'utf-8')

describe('a coluna existe e sobe onde tem de subir', () => {
  it('o schema tem sessionVersion começando em 1', () => {
    const schema = ler('prisma/schema.prisma')
    expect(schema).toMatch(/sessionVersion\s+Int\s+@default\(1\)/)
  })

  it('a migração existe, e não depende de o Prisma adivinhar', () => {
    const sql = ler('prisma/migrations/20261203090000_geracao_da_sessao/migration.sql')
    expect(sql).toContain('ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 1')
  })

  it('trocar a senha e recuperar a senha incrementam', () => {
    for (const rota of [
      'app/api/student/password/route.ts',
      'app/api/student/recovery/reset/route.ts',
      // Pôr a primeira senha numa conta que só tinha o link também fecha o que
      // o link abriu.
      'app/api/student/claim/route.ts',
    ]) {
      expect(ler(rota), rota).toContain('sessionVersion: { increment: 1 }')
    }
  })

  it('quem troca a senha recebe cookie novo, e não é expulso pela própria troca', () => {
    const rota = ler('app/api/student/password/route.ts')
    expect(rota).toContain('setStudentCookie(res, studentId, depois.sessionVersion)')
  })
})

describe('todo portão lê a geração', () => {
  /**
   * O risco real desta mudança não é errar a regra: é aplicá-la em metade dos
   * lugares. Um portão que PARECE fechado é pior do que um aberto, porque
   * ninguém volta a olhar. O `tsc` já cobra, porque `geracaoAtual` é
   * obrigatório em `podeAgirComo` — isto aqui é a segunda trava, legível.
   */
  it('nenhuma rota chama podeAgirComo sem a geração', () => {
    const rotas = [
      'lib/student-guard.ts',
      'app/api/student/nome/route.ts',
      'app/api/student/musicas/tarefas/route.ts',
      'app/api/duvidas/route.ts',
      'app/api/student/password/route.ts',
      'app/api/student/recovery/route.ts',
    ]
    for (const rota of rotas) {
      const fonte = ler(rota)
      const chamadas = fonte.split('podeAgirComo({').length - 1
      const geracoes = fonte.split('geracaoAtual:').length - 1
      expect(chamadas, rota).toBeGreaterThan(0)
      expect(geracoes, rota).toBe(chamadas)
    }
  })

  it('quem busca o aluno para autorizar também busca a coluna', () => {
    for (const rota of [
      'lib/student-guard.ts',
      'app/api/student/nome/route.ts',
      'app/api/student/musicas/tarefas/route.ts',
      'app/api/duvidas/route.ts',
    ]) {
      expect(ler(rota), rota).toContain('sessionVersion: true')
    }
  })

  it('/api/student/me mostra deslogado quando a geração venceu', () => {
    // Senão a tela seguiria dizendo "você está logado" para um cookie morto.
    const rota = ler('app/api/student/me/route.ts')
    expect(rota).toContain('sessao.geracao < student.sessionVersion')
  })
})
