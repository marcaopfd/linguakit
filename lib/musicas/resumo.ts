/**
 * A lista de músicas: capa, não conteúdo.
 *
 * ESTE ARQUIVO VAI PARA O NAVEGADOR.
 *
 * `lib/musicas/index.ts` monta a `Musica` completa, e completa quer dizer o
 * vocabulário do tema, as duas perguntas de interpretação com o gabarito e
 * as tarefas de escrita — as quarenta músicas são produto pago, menos uma de
 * cada família. A tela da lista não precisa de nada disso: ela desenha o
 * artista, o nome, o nível e o tamanho do trecho.
 *
 * Enquanto `view.tsx` importava `musicasDa` daqui, as quarenta aulas inteiras
 * viajavam no JavaScript de quem só queria ver a lista.
 *
 * `FAMILIAS` mora aqui porque é rótulo de seção, não conteúdo: o aluno lê os
 * quatro nomes na tela de qualquer jeito.
 */

import type { Familia } from './tipos'

export type MusicaResumo = {
  videoId: string
  artista: string
  nome: string
  familia: Familia
  nivel: string
  /** `pesada` = palavrão ou tema adulto. O aluno é avisado antes do play. */
  linguagem: 'livre' | 'pesada'
  inicio: number
  fim: number
  /** Se abre sem pagar. Decidido no servidor, por `musicaLivre`. */
  livre: boolean
}

/** A ordem em que as famílias aparecem na tela, com o nome que o aluno lê. */
export const FAMILIAS: { id: Familia; nome: string; sub: string }[] = [
  { id: 'pop', nome: 'Pop', sub: 'Letra simples e muito repetida. Comece por aqui.' },
  { id: 'classico', nome: 'Clássicos', sub: 'O que toca em qualquer bar do mundo há cinquenta anos.' },
  // A PRATELEIRA SEPARA POR DIFICULDADE DE OUVIDO, NÃO POR ANO — e agora o
  // rótulo diz isso.
  //
  // "Old school" e "atual" são palavras de época, e como época elas eram
  // falsas: em "Rap atual" estão C.R.E.A.M. (1993), Juicy (1994), Changes
  // (1998), Work It (2002) e Stronger (2007), cinco das nove; e em "old
  // school" está Hey Ya! (2003). Quem conhece rap lê a estante e vê erro;
  // quem não conhece aprende data errada numa aula de inglês.
  //
  // Mover as músicas seria o conserto errado: a ordem é de propósito, e é a
  // única coisa aqui que serve ao aluno. C.R.E.A.M. está no fim porque a
  // própria ficha dela avisa que é "a de gíria mais fechada" — ela é a
  // última da fila por ser a mais difícil, não por ser a mais nova. Mover
  // duas músicas também deixaria as outras três no lugar errado.
  //
  // Então o que muda é a etiqueta: ela passa a prometer o que a estante
  // entrega. O `id` fica, que é chave de dado e não texto de tela.
  { id: 'rap-antigo', nome: 'Rap, para começar', sub: 'Pronúncia marcada e refrão forte, mais fácil de acompanhar.' },
  { id: 'rap-atual', nome: 'Rap, o nível duro', sub: 'Rápido e cheio de gíria. O teste final do ouvido.' },
]

export function resumosDa(musicas: MusicaResumo[], familia: Familia): MusicaResumo[] {
  return musicas.filter(m => m.familia === familia)
}

/** Quantos segundos dura o trecho escolhido. Aparece no cartão. */
export function duracaoDoTrecho(m: Pick<MusicaResumo, 'inicio' | 'fim'>): number {
  return m.fim - m.inicio
}
