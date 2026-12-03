/**
 * O índice das trilhas: o bastante para desenhar os mapas, e nada do que se
 * paga para ler.
 *
 * ESTE ARQUIVO VAI PARA O NAVEGADOR, e é por isso que ele existe.
 *
 * O problema que ele resolve: `lib/trilhas/index.ts` monta a `Trilha` inteira
 * — dezoito módulos, cada lição com as frases em inglês, as armadilhas, os
 * exercícios e os gabaritos. Quando um componente `'use client'` importava
 * esse módulo, ou quando um Server Component passava o objeto inteiro como
 * prop, o Next empacotava tudo no JavaScript da página. Medido: 129 KB de
 * conteúdo pago num chunk que `/learn/<id>` carrega — a primeira tela de
 * TODO aluno, inclusive o grátis. O cadeado da interface estava trancando
 * uma porta ao lado de uma parede aberta.
 *
 * A régua, daqui para a frente: o cliente recebe `TrilhaResumo` e
 * `ModuloResumo`; o conteúdo de uma lição só atravessa quando o servidor já
 * conferiu o direito àquela lição, uma de cada vez.
 *
 * O que entra num resumo é o que a pessoa já vê de graça na tela — nome do
 * módulo, "Você consegue…", quantas lições tem, quantos minutos. Isso é
 * vitrine, e vitrine é para ser vista.
 */

import type { Tom, TrilhaId } from './tipos'

export type LicaoResumo = {
  id: string
  titulo: string
  consegue: string
  minutos: number
}

export type ModuloResumo = {
  id: string
  numero: number
  nome: string
  consegue: string
  emoji: string
  licoes: LicaoResumo[]
}

export type TrilhaResumo = {
  id: TrilhaId
  nome: string
  promessa: string
  emoji: string
  tom: Tom
  ritmo: string
  disponivel: boolean
  modulos: ModuloResumo[]
}

/** Para onde o cartão de um módulo leva. */
export function caminhoDoModulo(
  studentId: string,
  trilha: Pick<TrilhaResumo, 'id'>,
  modulo: Pick<ModuloResumo, 'id' | 'licoes'>,
): string | null {
  if (trilha.id === 'geral') return `/learn/${studentId}/module/${modulo.id}`
  // Trilha sem lição escrita ainda não abre: o cartão não leva a lugar nenhum
  // até ter, em vez de abrir uma tela vazia.
  return modulo.licoes.length ? `/learn/${studentId}/trilha/${trilha.id}/${modulo.id}` : null
}

/** Quantos módulos da trilha o aluno já terminou. */
export function concluidosNa(
  modulos: Pick<ModuloResumo, 'id' | 'licoes'>[],
  lessons: { moduleId: string; unitIndex: number }[],
  unidadesPorModulo: Map<string, number>,
): number {
  return modulos.filter(mod => {
    const total = unidadesPorModulo.get(mod.id) ?? mod.licoes.length
    if (!total) return false
    const feitas = new Set(lessons.filter(l => l.moduleId === mod.id).map(l => l.unitIndex))
    return feitas.size >= total
  }).length
}
