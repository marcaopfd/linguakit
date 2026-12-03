import 'server-only'

import cenas from '../trilhas/cenas.json'
import { CONTEUDO } from './conteudo'
import type { CenaBruta, Familia, Musica, PerguntaMusica } from './tipos'
import type { MusicaResumo } from './resumo'
import { girar, girosDoBloco } from '../girar'

export type { Familia, Musica, PerguntaMusica } from './tipos'
export type { MusicaResumo } from './resumo'
export { FAMILIAS, duracaoDoTrecho } from './resumo'

/**
 * ESTE MÓDULO NÃO PODE ENTRAR NO NAVEGADOR — daí o `server-only`.
 *
 * `MUSICAS` traz as quarenta aulas inteiras, com gabarito. Trinta e seis
 * delas são pagas. A tela da lista usa `./resumo`; a tela de uma música
 * recebe a aula do servidor, depois de `podeAbrir`.
 */

/**
 * As músicas prontas: a cena conferida (vídeo, canal, corte, nível) casada
 * com o conteúdo escrito à mão.
 *
 * `cenas.json` é a fonte única do vídeo e do corte, porque é o arquivo que o
 * `npm run check-scenes` confere contra o YouTube toda semana. O conteúdo
 * mora separado para que trocar um trecho de 0:55 para 1:10 não encoste no
 * texto da aula, e vice-versa.
 *
 * Uma música só entra na lista se tiver as duas metades. Música sem conteúdo
 * escrito seria uma tela vazia com um player no meio.
 */
const TODAS: Musica[] = (cenas as CenaBruta[])
  .filter(c => c.tipo === 'musica' && c.status === 'aprovada')
  .map(c => {
    const conteudo = CONTEUDO[c.videoId]
    return conteudo ? { ...c, ...conteudo } : null
  })
  .filter((m): m is Musica => m !== null)

export const MUSICAS = TODAS

export function musicasDa(familia: Familia): Musica[] {
  return MUSICAS.filter(m => m.familia === familia)
}

export function musica(videoId: string): Musica | null {
  return MUSICAS.find(m => m.videoId === videoId) ?? null
}

/**
 * A primeira música de cada família abre de graça; o resto é do plano.
 *
 * Quatro músicas livres não são amostra de cortesia: são uma de cada tipo de
 * dificuldade, para a pessoa descobrir onde o ouvido dela está antes de
 * decidir pagar.
 */
export function musicaLivre(m: Musica): boolean {
  return musicasDa(m.familia)[0]?.videoId === m.videoId
}

/**
 * As alternativas das perguntas de uma música, na ordem em que a tela
 * desenha.
 *
 * As oitenta perguntas das quarenta músicas foram escritas com a resposta
 * certa na PRIMEIRA alternativa — todas as oitenta. Clicar sempre na
 * primeira dava cem por cento numa seção paga. As duas perguntas de uma
 * música giram juntas, então a certa nunca cai no mesmo lugar nas duas;
 * cada alternativa volta com o índice que tinha no conteúdo, que é o que
 * `resposta` aponta. Ver lib/girar.ts.
 */
export function opcoesDaMusica(
  videoId: string,
  perguntas: readonly PerguntaMusica[],
): { item: string; original: number }[][] {
  const giros = girosDoBloco(perguntas.map((p, i) => ({
    chave: `${videoId}-${i}-${p.pergunta}`,
    total: p.opcoes.length,
    certa: p.resposta,
  })))
  return perguntas.map((p, i) => girar(p.opcoes, giros[i]))
}

/**
 * A lista de músicas em vitrine, já com o `livre` resolvido.
 *
 * O `livre` é decidido AQUI e não na tela: é uma regra de cobrança, e regra
 * de cobrança não se calcula no navegador de quem paga.
 */
export function resumoDasMusicas(): MusicaResumo[] {
  return MUSICAS.map(m => ({
    videoId: m.videoId,
    artista: m.artista,
    nome: m.nome,
    familia: m.familia,
    nivel: m.nivel,
    linguagem: m.linguagem,
    inicio: m.inicio,
    fim: m.fim,
    livre: musicaLivre(m),
  }))
}
