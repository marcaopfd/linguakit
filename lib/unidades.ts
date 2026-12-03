import 'server-only'
import { MODULES } from '@/lib/curriculum'
import { EN_MODULES } from '@/lib/curriculum-en'
import { TRILHAS } from '@/lib/trilhas'

/**
 * Esta unidade existe?
 *
 * `/api/progress` e `/api/attempts` gravam `moduleId` e `unitIndex` como
 * vieram do navegador. Conferiam quem estava pedindo — e nunca O QUÊ. Um
 * `curl` com `{"moduleId": "<60 mil caracteres>", "unitIndex": 999999}`
 * criava linha, e as duas tabelas têm índice único nesses campos: o lixo
 * entra, fica, e vai junto em toda consulta de progresso daquele aluno para
 * sempre. Pior, `concluidosNa` conta unidades feitas por módulo, então
 * unidades inventadas mexem no mapa que a pessoa usa para saber onde parou.
 *
 * A régua forte é esta, e não "corta em 200 caracteres": o conjunto de
 * unidades que existem é FINITO e está no código. Qualquer par fora dele é
 * engano ou é má-fé, e nos dois casos a resposta certa é 400.
 *
 * O id de módulo de nível ("a1") e o de trilha ("viagem-6") nunca colidem —
 * é decisão registrada em lib/trilhas/tipos.ts. Os cursos de português e de
 * inglês, sim, compartilham "a1".."c2", com a mesma contagem de unidades; a
 * coluna no banco também não os separa. Fica o MAIOR dos dois, para o dia em
 * que um dos cursos ganhar uma unidade e o outro não.
 */
const UNIDADES: Map<string, number> = (() => {
  const mapa = new Map<string, number>()

  const anota = (id: string, quantas: number) => {
    mapa.set(id, Math.max(mapa.get(id) ?? 0, quantas))
  }

  for (const mod of [...MODULES, ...EN_MODULES]) anota(mod.id, mod.units.length)

  for (const trilha of TRILHAS) {
    // O Inglês Geral empresta os módulos do currículo, já contados acima.
    if (trilha.id === 'geral') continue
    for (const mod of trilha.modulos) anota(mod.id, mod.licoes.length)
  }

  return mapa
})()

/** Quantas unidades este módulo tem, ou 0 se ele não existe. */
export function quantasUnidades(moduleId: string): number {
  return UNIDADES.get(moduleId) ?? 0
}

/**
 * Se este par (módulo, unidade) existe no curso.
 *
 * Recebe `unknown` de propósito: quem chama acabou de ler um JSON do
 * navegador, e o ponto é não confiar no tipo antes de perguntar.
 */
export function unidadeExiste(moduleId: unknown, unitIndex: unknown): boolean {
  if (typeof moduleId !== 'string' || !moduleId) return false
  if (typeof unitIndex !== 'number' || !Number.isInteger(unitIndex) || unitIndex < 0) return false
  return unitIndex < quantasUnidades(moduleId)
}
