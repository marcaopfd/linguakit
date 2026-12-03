import 'server-only'

import { MUSICAS } from './musicas'
import { SIMULACOES } from './trilhas/simulacoes'
import { TRILHAS, type Trilha } from './trilhas'
import type { NumerosDoProduto } from './numeros-tipos'
import { MODULES } from './curriculum'
import { EN_MODULES } from './curriculum-en'

/**
 * Os números do produto, contados do próprio conteúdo.
 *
 * A página de vendas lê daqui em vez de trazer "19 módulos" escrito à mão.
 * O motivo é simples: copy com número cravado apodrece. No dia em que uma
 * lição nova entrar, ou um módulo sair, a promessa da página mente sozinha —
 * e ninguém percebe, porque ninguém relê a landing.
 *
 * Contando do conteúdo, a página só pode prometer o que existe.
 */

export type { NumerosDoProduto } from './numeros-tipos'

function contarTrilha(trilha: Trilha) {
  let licoes = 0
  let frases = 0
  let exercicios = 0

  for (const modulo of trilha.modulos) {
    for (const licao of modulo.licoes) {
      licoes++
      for (const bloco of licao.blocos) {
        if (bloco.tipo === 'frases') frases += bloco.frases.length
        if (bloco.tipo === 'pratica') exercicios += bloco.itens.length
      }
    }
  }

  return { modulos: trilha.modulos.length, licoes, frases, exercicios }
}

export function numerosDoProduto(): NumerosDoProduto {
  // O Inglês Geral empresta os módulos do currículo A1–C2 e não tem lição
  // própria; contá-lo aqui misturaria duas coisas diferentes.
  const comConteudo = TRILHAS.filter(t => t.disponivel && t.id !== 'geral' && t.modulos.length > 0)

  const total = comConteudo.reduce(
    (soma, trilha) => {
      const t = contarTrilha(trilha)
      return {
        modulos: soma.modulos + t.modulos,
        licoes: soma.licoes + t.licoes,
        frases: soma.frases + t.frases,
        exercicios: soma.exercicios + t.exercicios,
      }
    },
    { modulos: 0, licoes: 0, frases: 0, exercicios: 0 },
  )

  return {
    trilhas: comConteudo.length,
    ...total,
    conversas: SIMULACOES.length,
    musicas: MUSICAS.length,
  }
}

/** Um número arredondado para baixo, para a página nunca prometer a mais. */
export function arredondaParaBaixo(n: number, passo = 10): number {
  return Math.floor(n / passo) * passo
}

/** O que existe no curso A1–C2, o que é grátis para sempre. */
export type NumerosDoCursoGeral = {
  niveis: number
  unidades: number
  /** Itens de prática de verdade: o que a pessoa responde. */
  exercicios: number
  /** Palavras e expressões com áudio. */
  palavras: number
  /** Falas de diálogo gravadas. */
  falas: number
}

/**
 * Conta o curso geral a partir do currículo.
 *
 * Existe por causa de um número errado: a home anunciava "+1.700 exercícios",
 * e exercício de verdade são 882. Os 1.700 só aparecem somando vocabulário,
 * falas de diálogo e erros comuns — que são conteúdo, mas não são exercício.
 *
 * Exagerar aqui é pior do que parece. Quem conta 1.700 e entrega 882 não
 * ganhou um aluno a mais: perdeu o direito de ser levado a sério no resto da
 * página, onde tudo é verdade. E 882 já é muita coisa — número específico
 * convence mais do que número redondo inflado.
 */
export function numerosDoCursoGeral(curso: 'pt' | 'en' = 'pt'): NumerosDoCursoGeral {
  /**
   * E ELE PRECISA SABER DE QUAL CURSO ESTÁ FALANDO.
   *
   * Contava `MODULES` sempre — o currículo de PORTUGUÊS para quem fala
   * inglês. Só que quem lê isto é a home, que é em português, se chama
   * "Aprenda inglês sozinho" e vende o curso de INGLÊS. Ela anunciava 882
   * exercícios e 550 palavras; o curso que ela vende tem 1250 e 650.
   *
   * O erro é do tipo que não dá reclamação: a página prometia MENOS do que
   * entrega, então ninguém se sente enganado. Entrega 368 exercícios a mais
   * do que anuncia e não ganha nada por eles — e, pior, o número que ela
   * mostra não é dela, é de outro produto.
   */
  const modulos = curso === 'en' ? EN_MODULES : MODULES

  let unidades = 0
  let exercicios = 0
  let palavras = 0
  let falas = 0

  for (const modulo of modulos) {
    for (const unidade of modulo.units) {
      unidades++
      for (const bloco of [...(unidade.exercises ?? []), ...(unidade.extraExercises ?? [])]) {
        exercicios += bloco.items?.length ?? 0
      }
      palavras += (unidade.vocabulary?.length ?? 0) + (unidade.extraVocab?.length ?? 0)
      falas += unidade.dialogue?.lines?.length ?? 0
    }
  }

  return { niveis: modulos.length, unidades, exercicios, palavras, falas }
}

