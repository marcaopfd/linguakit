import { NextRequest, NextResponse } from 'next/server'
import { prisma, withDb } from '@/lib/db'
import { negarSeNaoForOAluno } from '@/lib/student-guard'
import { unidadeExiste } from '@/lib/unidades'

/**
 * O progresso de um aluno: marcar unidade feita, e ler o que já foi feito.
 *
 * As duas pontas passam por `negarSeNaoForOAluno`. Antes qualquer um com o
 * link marcava aulas como concluídas na conta alheia — o que não rouba nada,
 * mas apaga o mapa de quem está estudando, e o progresso é o que a pessoa
 * tem para mostrar a si mesma.
 */

export async function POST(req: NextRequest) {
  try {
    const { studentId, moduleId, unitIndex } = await req.json()
    if (typeof studentId !== 'string' || !studentId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    /**
     * E A UNIDADE TEM DE EXISTIR.
     *
     * Antes bastava `moduleId` não ser vazio e `unitIndex` não ser
     * `undefined`. Um `curl` com um id de sessenta mil caracteres e a unidade
     * 999999 criava linha, e esta tabela tem índice único nesses campos: o
     * lixo entra, fica, e volta em toda leitura de progresso daquele aluno.
     * Como `concluidosNa` conta unidades por módulo, unidade inventada mexe
     * no mapa que a pessoa usa para saber onde parou.
     */
    if (!unidadeExiste(moduleId, unitIndex)) {
      return NextResponse.json({ error: 'Esta unidade não existe.' }, { status: 400 })
    }

    const negado = await negarSeNaoForOAluno(req, studentId)
    if (negado) return negado

    await withDb(() => prisma.studentLesson.upsert({
      where: { studentId_moduleId_unitIndex: { studentId, moduleId, unitIndex } },
      update: { completedAt: new Date() },
      create: { studentId, moduleId, unitIndex },
    }))

    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: 'Could not save progress' }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const studentId = searchParams.get('studentId')
  if (!studentId) return NextResponse.json({ error: 'Missing studentId' }, { status: 400 })

  const negado = await negarSeNaoForOAluno(req, studentId)
  if (negado) return negado

  try {
    const lessons = await withDb(() => prisma.studentLesson.findMany({
      take: 500, where: { studentId } }))
    return NextResponse.json({ lessons })
  } catch (err) {
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
