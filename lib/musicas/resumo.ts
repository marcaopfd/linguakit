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
  // Sem década na etiqueta, de propósito. A prateleira separa por DIFICULDADE
  // DE OUVIDO, não por ano: "Hey Ya!" é de 2003 e está aqui porque dá para
  // acompanhar, enquanto "C.R.E.A.M." é de 1993 e está no rap atual porque a
  // própria ficha dela avisa que é "a de gíria mais fechada". Enquanto o texto
  // dizia "Anos 80 e 90", a tela prometia uma coisa e entregava outra.
  { id: 'rap-antigo', nome: 'Rap old school', sub: 'Pronúncia marcada e refrão forte, mais fácil de acompanhar.' },
  { id: 'rap-atual', nome: 'Rap atual', sub: 'Rápido e cheio de gíria. O teste final do ouvido.' },
]

export function resumosDa(musicas: MusicaResumo[], familia: Familia): MusicaResumo[] {
  return musicas.filter(m => m.familia === familia)
}

/** Quantos segundos dura o trecho escolhido. Aparece no cartão. */
export function duracaoDoTrecho(m: Pick<MusicaResumo, 'inicio' | 'fim'>): number {
  return m.fim - m.inicio
}
