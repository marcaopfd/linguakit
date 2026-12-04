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
  /*
   * O resto do Unicode — emoji, seletores de variação, junções de largura
   * zero — sai inteiro. O `u` na expressão é o que impede partir um par
   * substituto ao meio e deixar meio emoji para trás.
   *
   * Apagar deixa buraco, e o buraco é fechado AQUI, junto do que saiu, em
   * vez de por uma limpeza no fim da função — porque esta função roda uma
   * vez por pedaço de texto, e pedaço nenhum sabe o que vem antes nem
   * depois dele. Um `.trim()` no fim comia o espaço de verdade:
   * `<T>{p.errado} {m.wrong}</T>` tem TRÊS filhos, e o do meio é um espaço
   * sozinho — o papel saiu com "Errado:I have 30 years.", e o fluxo do PDF
   * mostrava a prova: `1 0 0 1 32.004 0 cm` entre os dois desenhos, a
   * largura exata de "Errado:" em Helvetica-Bold 9, sem espaço. Na capa do
   * kit era pior: o filho `{'\n'}` sumia inteiro, e a promessa da trilha
   * grudava no "50frases para consultar sem internet".
   */
  s = s.replace(/[ \t]*[\u{0100}-\u{10FFFF}]+[ \t]*/gu, (buraco, pos: number, todo: string) => {
    // Na borda do pedaço não há o que separar: "alvo 🎯" é "alvo".
    if (pos === 0 || pos + buraco.length === todo.length) return ''
    // "Olá 👋, tudo bem" não pode virar "Olá , tudo bem".
    if (/[,.;:!?]/.test(todo[pos + buraco.length])) return ''
    // "Olá 👋 tudo bem" -> "Olá tudo bem"; "a🎯b" -> "ab".
    return buraco.includes(' ') ? ' ' : ''
  })
  return s.replace(/[ \t]{2,}/g, ' ')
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

export function T({ children, render, ...resto }: PropsDeTexto) {
  /*
   * `render` também passa pela peneira. Ele existe porque o número da
   * página só é conhecido na hora de desenhar, e o texto que ele devolve ia
   * direto para o papel: o rodapé da unidade saiu "LinguaKit  A1 · Hello &
   * Goodbye", com dois espaços onde o travessão da função tinha sido.
   */
  const dinamico = render
    ? {
        render: (dados: Parameters<NonNullable<typeof render>>[0]) => {
          const v = render(dados)
          return typeof v === 'string' ? paraPdf(v) : v
        },
      }
    : // A CHAVE NÃO PODE EXISTIR quando não há `render`: o layout decide o que
      // é nó dinâmico com `'render' in node.props`, e um `render={undefined}`
      // fazia TODO `<T>` do documento virar nó dinâmico — seis testes do PDF
      // quebraram de uma vez com "node.props.render is not a function".
      {}

  return (
    <Text {...resto} {...dinamico}>
      {Children.map(children, filho => (typeof filho === 'string' ? paraPdf(filho) : filho))}
    </Text>
  )
}
