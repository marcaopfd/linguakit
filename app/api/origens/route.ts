import { NextRequest, NextResponse } from 'next/server'
import { requireTeacher } from '@/lib/auth'
import { prisma, withDb } from '@/lib/db'
import { porOrigem, totais } from '@/lib/atribuicao'

/**
 * De onde vieram os alunos, e quantos pagaram.
 *
 * Só o professor. É a leitura de negócio do site inteiro, e não tem por que
 * sair de dentro do painel.
 *
 * Busca as linhas e soma em JS em vez de um `groupBy` no banco, de
 * propósito: quem decide se uma assinatura está valendo é `assinaturaValendo`
 * — que conhece plano pausado, cancelado e período pago que ainda corre —, e
 * reescrever essa regra em SQL criaria uma segunda verdade sobre quem é
 * assinante. Com o tamanho desta base, a soma em memória custa nada.
 */
export async function GET(req: NextRequest) {
  const negado = await requireTeacher(req)
  if (negado) return negado

  try {
    const alunos = await withDb(() => prisma.student.findMany({
      select: {
        origem: true,
        campanha: true,
        conteudo: true,
        referencia: true,
        plan: true,
        planStatus: true,
        renewsAt: true,
      },
    }))

    const linhas = porOrigem(alunos)
    return NextResponse.json({ linhas, totais: totais(linhas) })
  } catch {
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
