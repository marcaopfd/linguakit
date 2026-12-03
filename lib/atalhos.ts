/**
 * Para onde o portal deixa o aluno ir.
 *
 * Isto existe porque o portal tinha buracos, e não só por estilo. Antes
 * daqui, a dashboard ligava para Módulos, Revisar, Palavra e Dúvidas — e
 * mais nada. As Músicas só apareciam dentro do componente das trilhas, que
 * só existe no curso de inglês: quem estuda português abria o portal e não
 * havia caminho nenhum até elas. A Conversa e o Praticar estavam um nível
 * mais fundo, dentro de um módulo, onde ninguém procura.
 *
 * A decisão mora aqui, fora do React, por dois motivos: a tela já tinha 450
 * linhas, e uma lista de destinos é exatamente o tipo de coisa que um teste
 * consegue olhar. O componente só desenha o que esta função devolve.
 */

import type { IconName } from '@/components/Icon'
import type { ModuleSummary } from './curriculum-index'
import type { UiStrings } from './ui-strings'

export type Atalho = {
  id: string
  href: string
  icone: IconName
  titulo: string
  sub: string
  /** O acento é para o que tem algo esperando agora. No máximo um. */
  destaque: boolean
}

export type UnidadeApontada = {
  moduloId: string
  moduloLabel: string
  unidadeIndice: number
  unidadeTitulo: string
  temConversa: boolean
}

export function chaveDaUnidade(moduloId: string, indice: number): string {
  return moduloId + '-' + indice
}

/**
 * A primeira unidade que ainda não foi feita.
 *
 * Quem terminou tudo recebe a última, e não `null`: o botão "Praticar" tem de
 * continuar levando a algum lugar depois que a pessoa fecha o curso. Quem não
 * fez nenhuma recebe a primeira, que é o caso de quem acabou de se cadastrar.
 */
export function proximaUnidade(
  modules: ModuleSummary[],
  feitas: Set<string>,
): UnidadeApontada | null {
  let ultima: UnidadeApontada | null = null

  for (const mod of modules) {
    for (let i = 0; i < mod.units.length; i++) {
      const u = mod.units[i]
      const apontada: UnidadeApontada = {
        moduloId: mod.id,
        moduloLabel: mod.label,
        unidadeIndice: i,
        unidadeTitulo: u.title,
        temConversa: u.temConversa,
      }
      ultima = apontada
      if (!feitas.has(chaveDaUnidade(mod.id, i))) return apontada
    }
  }

  return ultima
}

/**
 * A primeira unidade não feita QUE TENHA CONVERSA.
 *
 * Separada da de cima porque nem toda unidade tem diálogo longo o bastante
 * para virar conversa, e um botão grande que cai em 404 é pior do que botão
 * nenhum. Sem nenhuma, o atalho da conversa simplesmente não aparece.
 */
export function proximaConversa(
  modules: ModuleSummary[],
  feitas: Set<string>,
): UnidadeApontada | null {
  let primeira: UnidadeApontada | null = null

  for (const mod of modules) {
    for (let i = 0; i < mod.units.length; i++) {
      const u = mod.units[i]
      if (!u.temConversa) continue
      const apontada: UnidadeApontada = {
        moduloId: mod.id,
        moduloLabel: mod.label,
        unidadeIndice: i,
        unidadeTitulo: u.title,
        temConversa: true,
      }
      primeira ??= apontada
      if (!feitas.has(chaveDaUnidade(mod.id, i))) return apontada
    }
  }

  return primeira
}

export type DadosDosAtalhos = {
  studentId: string
  modules: ModuleSummary[]
  feitas: Set<string>
  /** Trilhas só existem no curso de inglês. */
  temTrilhas: boolean
  trilhaAtiva: string
  /** `null` enquanto a contagem não chegou do servidor. */
  paraRevisar: number | null
  musicas: number
  t: UiStrings
}

/**
 * A grade. A ordem é a do dia de estudo, não a do mapa do site: primeiro para
 * onde se vai estudar, depois o que ficou pendente, por último o que se
 * pergunta. Minha conta fica de fora de propósito — ela mora no cabeçalho,
 * que é onde se guarda quem você é, e repeti-la aqui tiraria um lugar de uma
 * seção que ninguém acha.
 */
export function atalhosDoAluno(d: DadosDosAtalhos): Atalho[] {
  const { t } = d
  const base = '/learn/' + d.studentId
  const proxima = proximaUnidade(d.modules, d.feitas)
  const conversa = proximaConversa(d.modules, d.feitas)
  const revisarAgora = (d.paraRevisar ?? 0) > 0

  const lista: Atalho[] = []

  if (d.temTrilhas) {
    lista.push({
      id: 'trilha',
      href: base + '/trilha/' + d.trilhaAtiva,
      icone: 'target',
      titulo: t.atalhoTrilha,
      sub: t.atalhoTrilhaSub,
      destaque: false,
    })
  }

  lista.push({
    id: 'modulos',
    href: base + '/module/' + (proxima?.moduloId ?? d.modules[0]?.id ?? 'a1'),
    icone: 'book',
    titulo: t.atalhoModulos,
    sub: t.atalhoModulosSub(d.modules.length),
    destaque: false,
  })

  if (proxima) {
    lista.push({
      id: 'praticar',
      href: base + '/praticar/' + proxima.moduloId + '/' + proxima.unidadeIndice,
      icone: 'pencil',
      titulo: t.atalhoPraticar,
      sub: t.atalhoPraticarSub,
      destaque: false,
    })
  }

  if (conversa) {
    lista.push({
      id: 'conversa',
      href: base + '/conversa/' + conversa.moduloId + '/' + conversa.unidadeIndice,
      icone: 'speaker',
      titulo: t.atalhoConversa,
      sub: t.atalhoConversaSub,
      destaque: false,
    })
  }

  /**
   * Músicas só para quem aprende INGLÊS, pelo mesmo `temTrilhas` da trilha.
   *
   * São quarenta músicas em inglês escolhidas para quem fala português, e a
   * página responde 404 quando o curso não é 'en' — está escrito na própria
   * rota. O atalho, porém, aparecia para todo mundo: quem estuda português
   * via "Músicas" na home e clicava direto num "Esta página não existe".
   */
  if (d.temTrilhas) {
    lista.push({
      id: 'musicas',
      href: base + '/musicas',
      icone: 'headphones',
      titulo: t.atalhoMusicas,
      sub: t.atalhoMusicasSub(d.musicas),
      destaque: false,
    })
  }

  lista.push({
    id: 'revisar',
    href: base + '/revisar',
    icone: 'repeat',
    titulo: t.atalhoRevisar,
    sub: revisarAgora ? t.atalhoRevisarSub(d.paraRevisar as number) : t.atalhoRevisarZero,
    // O único que pode acender: é o que tem trabalho esperando hoje.
    destaque: revisarAgora,
  })

  lista.push({
    id: 'palavra',
    href: base + '/palavra',
    icone: 'key',
    titulo: t.atalhoPalavra,
    sub: t.atalhoPalavraSub,
    destaque: false,
  })

  lista.push({
    id: 'duvidas',
    href: base + '/duvidas',
    icone: 'chat',
    titulo: t.atalhoDuvidas,
    sub: t.atalhoDuvidasSub,
    destaque: false,
  })

  return lista
}
