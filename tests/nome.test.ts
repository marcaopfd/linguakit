import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { LIMITE_NOME, limparNome } from '@/lib/nome'

const ler = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

describe('limpar o nome', () => {
  it('junta o espaço que vem de texto colado', () => {
    expect(limparNome('  Marcos   Paulo \n Dias ')).toBe('Marcos Paulo Dias')
  })

  it('aceita apelido e nome de uma letra', () => {
    // É a saudação, não um documento. Qualquer coisa que a pessoa reconheça
    // como ela serve.
    expect(limparNome('marcão')).toBe('marcão')
    expect(limparNome('J')).toBe('J')
  })

  it('recusa vazio e o que não é texto', () => {
    for (const ruim of ['', '   ', '\n\t', null, undefined, 42, {}]) {
      expect(limparNome(ruim), String(ruim)).toBeNull()
    }
  })

  it('corta no limite em vez de recusar', () => {
    expect(limparNome('a'.repeat(LIMITE_NOME + 40))?.length).toBe(LIMITE_NOME)
  })
})

describe('a fronteira cliente/servidor', () => {
  it('lib/nome.ts não arrasta nada de servidor para o navegador', () => {
    // A tela da Conta é componente de cliente. Enquanto isto morava em
    // student-auth.ts — que importa crypto e NextRequest — funcionava por
    // sorte do empacotador, e sorte de empacotador quebra numa atualização,
    // longe de quem escreveu.
    const fonte = ler('lib/nome.ts')
    expect(fonte).not.toMatch(/from 'next\/server'/)
    expect(fonte).not.toMatch(/require\(|from 'crypto'|from 'node:/)
    expect(fonte).not.toMatch(/^import /m)
  })

  it('as duas pontas leem o mesmo limite', () => {
    expect(ler('app/api/student/nome/route.ts')).toContain("from '@/lib/nome'")
    expect(ler('app/learn/[studentId]/conta/view.tsx')).toContain("from '@/lib/nome'")
  })
})

describe('trocar o nome', () => {
  const rota = ler('app/api/student/nome/route.ts')

  it('passa por podeAgirComo, e não só pelo id no corpo', () => {
    // Trocar o sotaque muda a voz da lição; isto muda como a pessoa é
    // chamada. Para quem tem senha, o link /learn/<id> não basta.
    expect(rota).toContain('podeAgirComo')
    expect(rota).toContain('sessaoDoAluno(req)')
    // E a geração da sessão, senão o cookie derrubado por uma troca de senha
    // ainda renomearia a conta.
    expect(rota).toContain('geracaoAtual: aluno.sessionVersion')
  })

  it('limpa antes de gravar', () => {
    expect(rota.indexOf('limparNome')).toBeLessThan(rota.indexOf('prisma.student.update'))
  })
})
