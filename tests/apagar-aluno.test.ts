import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { semComentarios } from './sem-comentarios'

const raiz = process.cwd()
const ler = (f: string) => readFileSync(join(raiz, f), 'utf-8')

const schema = ler('prisma/schema.prisma')
const rota = ler('app/api/students/[id]/route.ts')

/** O bloco de um model, para medir uma tabela sem acertar outra. */
function modelo(nome: string): string {
  const inicio = schema.indexOf(`model ${nome} {`)
  expect(inicio, `model ${nome}`).toBeGreaterThan(-1)
  return schema.slice(inicio, schema.indexOf('\n}', inicio))
}

describe('apagar um aluno apaga o que é dele', () => {
  /**
   * As seis chaves estrangeiras eram RESTRICT, então a rota limpava as seis
   * tabelas na ordem certa, à mão, antes de apagar a pessoa. Funcionava, e era
   * uma armadilha com data marcada: a sétima tabela ligada a Student entraria
   * no schema sem a linha correspondente aqui, e apagar um aluno passaria a
   * falhar — no MEIO, com as tabelas anteriores já limpas e a pessoa ainda lá.
   */
  const COM_CASCADE = [
    'TestResult', 'ReviewItem', 'ExerciseAttempt', 'StudentLesson', 'MusicNote', 'Question',
  ]

  for (const tabela of COM_CASCADE) {
    it(`${tabela} sai junto com o aluno, decidido no banco`, () => {
      expect(modelo(tabela)).toMatch(
        /student\s+Student\??\s+@relation\(fields: \[studentId\], references: \[id\], onDelete: Cascade\)/,
      )
    })
  }

  it('PaymentNotice continua FORA do cascade, de propósito', () => {
    // É o registro do que a Kiwify disse, e precisa existir mesmo quando ainda
    // não há aluno nenhum com aquele e-mail — quem compra antes de criar a
    // conta. Ligar por chave estrangeira apagaria o comprovante do pagamento.
    const bloco = modelo('PaymentNotice')
    expect(bloco).not.toContain('@relation')
    expect(bloco).toContain('studentId  String?')
  })

  it('a migração troca as seis restrições, e não só o schema', () => {
    // Cascade é regra de BANCO. Mudar só o schema do Prisma deixa a produção
    // com RESTRICT e o código achando que é cascade.
    const pasta = readdirSync(join(raiz, 'prisma/migrations'))
      .find(d => d.endsWith('_cascade_e_indices'))
    expect(pasta, 'migração do cascade').toBeTruthy()
    const sql = ler(`prisma/migrations/${pasta}/migration.sql`)
    for (const tabela of COM_CASCADE) {
      expect(sql, tabela).toContain(`ALTER TABLE "${tabela}" ADD CONSTRAINT "${tabela}_studentId_fkey"`)
    }
    expect(sql.match(/ON DELETE CASCADE/g)?.length).toBe(COM_CASCADE.length)
  })
})

describe('a exclusão é tudo ou nada', () => {
  const codigo = semComentarios(rota)

  it('roda numa transação', () => {
    // Sem transação, uma falha no meio — Neon caindo, tempo da função
    // estourando — deixava a pessoa existindo pela metade: respostas e dúvidas
    // apagadas, aluno ainda lá. Numa exclusão pedida por direito da LGPD,
    // "apagou metade" é o pior resultado: o dado some, o registro fica, e
    // ninguém sabe olhando a tela.
    expect(codigo).toContain('prisma.$transaction')
  })

  it('não voltou a apagar tabela por tabela', () => {
    for (const tabela of ['question', 'musicNote', 'reviewItem', 'exerciseAttempt', 'testResult', 'studentLesson']) {
      expect(codigo, tabela).not.toContain(`${tabela}.deleteMany`)
    }
  })

  it('os avisos de pagamento saem pelo id E pelo e-mail', () => {
    // O aviso que chegou antes de a conta existir só conhece o e-mail.
    expect(codigo).toContain('paymentNotice.deleteMany')
    expect(codigo).toContain('{ email: indo.email }')
  })

  it('id que não existe responde 404, e não 500', () => {
    // Antes era 500: `student.delete` lança P2025 e caía no catch genérico.
    // "Não deu" e "já não existia" são respostas diferentes.
    expect(codigo).toContain("{ error: 'Not found' }, { status: 404 }")
  })

  it('continua sendo só do professor', () => {
    expect(codigo.indexOf('requireTeacher')).toBeLessThan(codigo.indexOf('$transaction'))
  })
})

describe('os índices casam com consultas que existem', () => {
  /**
   * Índice que ninguém usa não é grátis: custa em cada escrita e em cada
   * backup. Cada um destes casa, na mesma ordem de colunas, com uma consulta
   * já escrita no código — e o teste aponta onde ela está.
   */
  const CASOS: [string, string, string][] = [
    ['ExerciseAttempt', '@@index([studentId, answeredAt])',
      'app/api/attempts/route.ts'],
    ['StudentLesson', '@@index([studentId, completedAt])',
      'app/api/students/[id]/route.ts'],
    // As duas consultas do painel saíram da página para lib/duvidas.ts, onde
    // dá para medi-las; o índice serve as duas, e é lá que o `orderBy` mora.
    ['Question', '@@index([answeredAt, createdAt])',
      'lib/duvidas.ts'],
    ['PaymentNotice', '@@index([email, appliedAt, createdAt])',
      'lib/pagamento.ts'],
  ]

  for (const [tabela, indice, onde] of CASOS) {
    it(`${tabela} ${indice} serve a ${onde}`, () => {
      expect(modelo(tabela)).toContain(indice)
      // A consulta que o justifica ainda existe.
      expect(ler(onde)).toContain('orderBy')
    })
  }

  it('os dois índices simples de PaymentNotice saíram, por serem prefixo dos novos', () => {
    const bloco = modelo('PaymentNotice')
    expect(bloco).not.toContain('@@index([email])')
    expect(bloco).not.toContain('@@index([studentId])')
  })

  it('o índice de origem está DECLARADO, e não só criado à mão', () => {
    // Ele existia no banco desde 20261129200000_origem_do_aluno e faltava no
    // schema, então todo `prisma migrate diff` propunha APAGÁ-LO. Divergência
    // de schema é o tipo de coisa que se descobre no dia do deploy.
    expect(modelo('Student')).toContain('@@index([origem])')
  })
})
