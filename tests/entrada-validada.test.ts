import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { LIMITE_DA_SENHA, MINIMO_DA_SENHA, senhaServe } from '@/lib/senha'
import { isValidEmail, LIMITE_DO_EMAIL } from '@/lib/student-auth'
import { quantasUnidades, unidadeExiste } from '@/lib/unidades'
import { semComentarios } from './sem-comentarios'

const raiz = process.cwd()
const ler = (f: string) => readFileSync(join(raiz, f), 'utf-8')

describe('a unidade tem de existir no curso', () => {
  /**
   * `/api/progress` e `/api/attempts` conferiam QUEM estava pedindo e nunca O
   * QUÊ: bastava `moduleId` não ser vazio e `unitIndex` não ser `undefined`.
   * As duas tabelas têm índice único no par (aluno, módulo, unidade), então
   * um par inventado é linha PERMANENTE no histórico daquele aluno — e, em
   * ReviewItem, na fila que a tela chama de "seus erros".
   */
  it('aceita as unidades que existem mesmo', () => {
    // Níveis (os dois cursos usam os mesmos ids, com a mesma contagem).
    expect(unidadeExiste('a1', 0)).toBe(true)
    expect(unidadeExiste('a1', quantasUnidades('a1') - 1)).toBe(true)
    expect(unidadeExiste('c2', 0)).toBe(true)
    // Trilhas.
    expect(unidadeExiste('viagem-1', 0)).toBe(true)
    expect(unidadeExiste('morar-1', 1)).toBe(true)
  })

  it('recusa a unidade logo depois da última', () => {
    // O caso de fronteira que um `>` escrito como `>=` deixaria passar.
    expect(unidadeExiste('a1', quantasUnidades('a1'))).toBe(false)
    expect(unidadeExiste('viagem-1', quantasUnidades('viagem-1'))).toBe(false)
  })

  it('recusa módulo que não existe, inclusive o id gigante', () => {
    expect(unidadeExiste('nao-existe', 0)).toBe(false)
    expect(unidadeExiste('', 0)).toBe(false)
    expect(unidadeExiste('a'.repeat(60_000), 0)).toBe(false)
  })

  it('recusa índice que não é inteiro não negativo', () => {
    for (const ruim of [-1, 1.5, NaN, Infinity, -0.0001]) {
      expect(unidadeExiste('a1', ruim), String(ruim)).toBe(false)
    }
  })

  it('recusa tipo errado em vez de estourar', () => {
    // Quem chama acabou de ler um JSON do navegador: o tipo é promessa, não
    // fato.
    for (const ruim of [null, undefined, 0, {}, [], true, '0']) {
      expect(unidadeExiste(ruim, 0), `módulo ${String(ruim)}`).toBe(false)
    }
    for (const ruim of [null, undefined, '0', {}, [], true]) {
      expect(unidadeExiste('a1', ruim), `unidade ${String(ruim)}`).toBe(false)
    }
  })

  it('a trilha sem conteúdo não aceita unidade nenhuma', () => {
    // "online" e "vender" aparecem na home marcadas como em breve e não têm
    // lição escrita. Nenhuma unidade delas pode ser marcada como feita.
    expect(quantasUnidades('online-1')).toBe(0)
    expect(unidadeExiste('online-1', 0)).toBe(false)
  })

  it('as duas rotas perguntam antes de gravar', () => {
    for (const rota of ['app/api/progress/route.ts', 'app/api/attempts/route.ts']) {
      const fonte = ler(rota)
      expect(fonte, rota).toContain('unidadeExiste(moduleId, unitIndex)')
      expect(fonte.indexOf('unidadeExiste'), rota)
        .toBeLessThan(fonte.indexOf('withDb(() => prisma'))
    }
  })
})

describe('a senha tem teto, e não só piso', () => {
  /**
   * `verifyPassword` chama `scryptSync` — SÍNCRONO — na string que chegou do
   * navegador, e handler de rota do App Router não tem limite de corpo por
   * padrão. Uma "senha" de alguns megabytes fazia o servidor derivar o hash
   * dela com o laço de eventos parado. Não rouba nada; só deixa o site fora
   * do ar de graça, inclusive para quem está estudando.
   */
  it('aceita do mínimo ao limite', () => {
    expect(senhaServe('a'.repeat(MINIMO_DA_SENHA))).toBe(true)
    expect(senhaServe('a'.repeat(LIMITE_DA_SENHA))).toBe(true)
  })

  it('recusa curta demais e longa demais', () => {
    expect(senhaServe('a'.repeat(MINIMO_DA_SENHA - 1))).toBe(false)
    expect(senhaServe('a'.repeat(LIMITE_DA_SENHA + 1))).toBe(false)
    expect(senhaServe('a'.repeat(5_000_000))).toBe(false)
  })

  it('recusa o que não é texto', () => {
    for (const ruim of [null, undefined, 12345678, {}]) {
      expect(senhaServe(ruim), String(ruim)).toBe(false)
    }
  })

  it('cabe num gerenciador de senhas sem aperto', () => {
    // O limite existe pelo custo do scrypt, não para apertar ninguém: os
    // padrões de gerenciador ficam entre 16 e 32 caracteres.
    expect(LIMITE_DA_SENHA).toBeGreaterThanOrEqual(64)
  })

  it('toda rota que recebe senha usa a mesma régua', () => {
    for (const rota of [
      'app/api/student/signup/route.ts',
      'app/api/student/claim/route.ts',
      'app/api/student/password/route.ts',
      'app/api/student/recovery/reset/route.ts',
    ]) {
      expect(ler(rota), rota).toContain('senhaServe(')
      // E a regra antiga não pode voltar a conviver com a nova.
      expect(ler(rota), rota).not.toContain('length < 8')
    }
  })

  it('o teto vale antes do scrypt, também onde a senha é só conferida', () => {
    // Login, troca de senha (campo "atual") e pedido de código novo não
    // VALIDAM senha nova — eles conferem uma existente, e é aí que o scrypt
    // roda.
    for (const rota of [
      'app/api/student/login/route.ts',
      'app/api/student/password/route.ts',
      'app/api/student/recovery/route.ts',
    ]) {
      const fonte = ler(rota)
      expect(fonte, rota).toContain('LIMITE_DA_SENHA')
      expect(fonte.indexOf('LIMITE_DA_SENHA'), rota)
        .toBeLessThan(fonte.indexOf('verifyPassword('))
    }
  })
})

describe('e-mail e nome também têm tamanho', () => {
  it('o e-mail para no teto da RFC', () => {
    const gigante = 'a'.repeat(LIMITE_DO_EMAIL) + '@example.com'
    expect(isValidEmail(gigante)).toBe(false)
    expect(isValidEmail('ana@example.com')).toBe(true)
  })

  it('o cadastro limpa o nome com a mesma régua da tela de Conta', () => {
    // Antes era `name.trim()` solto: nome de qualquer tamanho entrava pelo
    // CADASTRO, e só a troca de nome tinha limite. A porta aberta era a de
    // entrada.
    const rota = semComentarios(ler('app/api/student/signup/route.ts'))
    expect(rota).toContain('limparNome(name)')
    expect(rota).not.toContain('name.trim()')
  })
})
