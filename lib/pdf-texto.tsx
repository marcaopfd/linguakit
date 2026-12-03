import { Text } from '@react-pdf/renderer'
import { Children, type ComponentProps } from 'react'

/**
 * O que a Helvetica do PDF deixa passar — e o que ela engole calada.
 *
 * ─── O QUE FOI MEDIDO ───────────────────────────────────────────────────
 *
 * O `@react-pdf/renderer` desenha com as fontes padrão do PDF, e a Helvetica
 * só conhece o Latin-1. Tudo fora disso ela DESCARTA sem erro nenhum: o PDF
 * sai, abre, e só falta pedaço. Rendendo uma página de prova e lendo os
 * fluxos de texto de volta:
 *
 *     'travessao — fim'      ->  'travessao  fim'     (o travessão sumiu)
 *     'aspas “curvas” fim'   ->  'aspas curvas fim'   (as aspas sumiram)
 *     'reticencias … fim'    ->  'reticencias  fim'
 *     'check ✓ cruz ✗'       ->  dois bytes de controle, invisíveis
 *     'alvo 🎯'              ->  'alvo ' e um glifo de lixo
 *     '🇧🇷'                   ->  '<ç<÷'
 *     'ação coração'         ->  intacto (acento é Latin-1)
 *
 * E isso não é problema só dos enfeites do modelo: o CONTEÚDO tem 488
 * travessões e 127 setas nos dois currículos. A seta é a pior delas, porque
 * ela carrega sentido — "Eu + sou → Eu sou professor" virava "Eu + sou  Eu
 * sou professor", e a estrutura da gramática deixava de ser legível.
 *
 * ─── O QUE ESTA FUNÇÃO FAZ ──────────────────────────────────────────────
 *
 * Troca o que tem equivalente em ASCII, apaga o que não tem (emoji), e
 * limpa o espaço dobrado que sobra. O que ela NÃO faz é inventar: nada aqui
 * muda o texto que o aluno lê na tela, só o que vai para o papel.
 *
 * E ela toca SÓ no que a Helvetica não desenha. A primeira versão trocava
 * também o ponto médio · por hífen, e o · é Latin-1: o PDF saía com
 * "He-She + is" onde o conteúdo diz "He·She + is", e o rodapé virava
 * "by Marcos - linguakit...". Conserto que estraga o que estava bom é
 * conserto pior que o defeito.
 *
 * A outra saída seria embutir uma fonte Unicode no PDF. Custa ~300 KB por
 * download e o kit de bolso é feito para caber no celular; com a troca, o
 * papel diz a mesma coisa com os caracteres que a Helvetica desenha.
 */
const TROCAS: [RegExp, string][] = [
  [/[—–‒]/g, '-'],        // travessões
  [/→/g, '->'],           // a seta da gramática: 127 delas nos currículos
  [/←/g, '<-'],
  [/⇒/g, '=>'],
  [/[“”„]/g, '"'],        // aspas curvas (« » são Latin-1 e desenham bem)
  [/[‘’‚]/g, "'"],
  [/…/g, '...'],          // reticências de um caractere só
  [/[•●▪]/g, '-'],        // marcadores de lista
  [/✓/g, 'OK'],           // viravam byte de CONTROLE: invisíveis no papel
  [/✗/g, 'X'],
  [/\u00A0/g, ' '],       // espaço que não quebra
  [/−/g, '-'],            // o sinal de menos de verdade
]

export function paraPdf(texto: string): string {
  let s = texto
  for (const [de, para] of TROCAS) s = s.replace(de, para)
  // O resto do Unicode — emoji, seletores de variação, junções de largura
  // zero — sai inteiro. O `u` na expressão é o que impede partir um par
  // substituto ao meio e deixar meio emoji para trás.
  s = s.replace(/[\u{0100}-\u{10FFFF}]/gu, '')
  // Apagar deixa buraco: "Olá 👋 tudo bem" não pode virar "Olá  tudo bem".
  return s.replace(/[ \t]{2,}/g, ' ').replace(/ +([,.;:!?])/g, '$1').trim()
}

/**
 * `Text` do PDF, com o texto já passado pela peneira.
 *
 * É um componente, e não uma chamada em cada `{v.pt}`, porque são dezenas
 * de pontos de texto nos dois modelos: um que esquecesse a chamada voltaria
 * a perder travessão e seta sem ninguém notar. Há teste proibindo `<Text`
 * cru nos dois arquivos.
 */
type PropsDeTexto = Extract<ComponentProps<typeof Text>, { children?: unknown }>

export function T({ children, ...resto }: PropsDeTexto) {
  return (
    <Text {...resto}>
      {Children.map(children, filho => (typeof filho === 'string' ? paraPdf(filho) : filho))}
    </Text>
  )
}
