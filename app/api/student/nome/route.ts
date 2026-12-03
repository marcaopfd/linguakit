import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { limparNome } from '@/lib/nome'
import { podeAgirComo, sessaoDoAluno } from '@/lib/student-auth'

/**
 * Trocar o nome que aparece na saudação.
 *
 * Não existia. Quem digitasse um apelido no cadastro ficava com ele para
 * sempre — e um campo que você não consegue corrigir é o tipo de coisa que
 * faz o produto parecer abandonado, mesmo quando o resto funciona.
 *
 * Passa por `podeAgirComo`, e não pelo "veio um studentId no corpo" que o
 * sotaque usa: o sotaque muda a voz da lição, isto muda como a pessoa é
 * chamada. Para quem tem senha, o link /learn/<id> não basta.
 */
export async function POST(req: NextRequest) {
  try {
    const { studentId, nome } = await req.json()
    if (typeof studentId !== 'string' || !studentId) {
      return NextResponse.json({ error: 'Missing studentId' }, { status: 400 })
    }

    const limpo = limparNome(nome)
    if (!limpo) {
      return NextResponse.json({ error: 'Escreva como você quer ser chamado.' }, { status: 400 })
    }

    const aluno = await withDb(() => prisma.student.findUnique({
      where: { id: studentId },
      select: { password: true, sessionVersion: true },
    }))
    if (!aluno) return NextResponse.json({ error: 'Sem acesso.' }, { status: 403 })
    if (!podeAgirComo({
      sessao: sessaoDoAluno(req),
      studentId,
      temSenha: aluno.password !== null,
      geracaoAtual: aluno.sessionVersion,
    })) {
      return NextResponse.json({ error: 'Sem acesso.' }, { status: 403 })
    }

    await withDb(() => prisma.student.update({
      where: { id: studentId },
      data: { name: limpo },
    }))

    return NextResponse.json({ ok: true, nome: limpo })
  } catch {
    return NextResponse.json({ error: 'Não foi possível salvar o nome.' }, { status: 500 })
  }
}
