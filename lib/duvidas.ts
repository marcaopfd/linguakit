/**
 * As dúvidas dos alunos.
 *
 * A regra que organiza tudo aqui: **nada do que um aluno escreve vai ao ar
 * sem o professor mandar.** Uma caixa de texto pública num site que vende
 * produto é um convite a spam, e página indexada não se desfaz — então
 * `published` nasce falso e só sai do falso por uma ação humana.
 *
 * A segunda regra: o nome de quem perguntou nunca é publicado. A pessoa
 * mandou uma dúvida, não um depoimento.
 */

/** O teto do que o aluno escreve. Generoso para dúvida, finito para o banco. */
export const LIMITE_PERGUNTA = 1200

/** O teto da resposta do professor. */
export const LIMITE_RESPOSTA = 6000

/** O mínimo para uma pergunta ser uma pergunta, e não um teste de teclado. */
export const MINIMO_PERGUNTA = 12

export type ProblemaNaPergunta = 'curta' | 'vazia'

/**
 * Limpa o texto da pergunta, ou diz por que ele não serve.
 *
 * Corta no limite em vez de recusar: devolver erro para quem escreveu demais
 * apaga o que a pessoa acabou de digitar.
 */
export function limparPergunta(bruto: unknown): { ok: true; texto: string } | { ok: false; erro: ProblemaNaPergunta } {
  if (typeof bruto !== 'string') return { ok: false, erro: 'vazia' }
  // Espaço em excesso vira um espaço: a pessoa cola de outro lugar e vem com
  // quebra de linha dupla, tabulação e espaço no fim.
  const texto = bruto.replace(/\s+/g, ' ').trim()
  if (!texto) return { ok: false, erro: 'vazia' }
  if (texto.length < MINIMO_PERGUNTA) return { ok: false, erro: 'curta' }
  return { ok: true, texto: texto.slice(0, LIMITE_PERGUNTA) }
}

/** O que a tela diz para cada problema, em português, sem jargão. */
export function recadoDoProblema(erro: ProblemaNaPergunta): string {
  return erro === 'curta'
    ? `Escreva um pouco mais — pelo menos ${MINIMO_PERGUNTA} caracteres, para dar para entender a dúvida.`
    : 'Escreva a sua dúvida antes de enviar.'
}

export type DuvidaGuardada = {
  text: string
  publishedText: string | null
  answer: string | null
  published: boolean
}

/**
 * Se esta dúvida pode ir ao ar.
 *
 * Publicar pergunta sem resposta deixaria no site uma dúvida de aluno em
 * aberto, assinada pelo produto — exatamente a prova contrária da que a
 * página quer dar.
 */
export function podePublicar(d: Pick<DuvidaGuardada, 'answer'>): boolean {
  return Boolean(d.answer && d.answer.trim().length > 0)
}

/**
 * O texto da pergunta como o público vê.
 *
 * O professor pode reescrever a pergunta ao publicar, e isso não é maquiagem:
 * dúvida real vem com nome de rua, nome de empresa e coisa que a pessoa não
 * queria num site. Publicar o original sem revisão seria publicar dado
 * pessoal de alguém que só queria tirar uma dúvida.
 */
export function perguntaPublica(d: Pick<DuvidaGuardada, 'text' | 'publishedText'>): string {
  const limpa = d.publishedText?.trim()
  return limpa && limpa.length > 0 ? limpa : d.text
}

/**
 * ────────────────────────────────────────────────────────────────────────────
 * AS DUAS CONSULTAS DO PAINEL, COMO VALORES — E POR QUE SÃO DUAS.
 *
 * O painel fazia UMA consulta: `orderBy: [{ answeredAt: 'asc' }, { createdAt:
 * 'asc' }], take: 200`. O comentário dela, e o do modelo no schema, diziam "as
 * não respondidas primeiro". Medido no banco de desenvolvimento com três
 * respondidas e uma nova: a nova sai em QUARTO lugar, e com a janela cheia ela
 * não sai. Em Postgres, `ASC` põe NULL no FIM — então `answeredAt: null`, que é
 * exatamente a dúvida que ninguém respondeu, afundava. Com 200 respostas no
 * histórico, uma dúvida nova simplesmente não apareceria nunca mais: o aluno
 * pagou pela resposta à mão e ela ficaria invisível para quem responde.
 *
 * `nulls: 'first'` conserta a ordem, e não conserta a janela: com ele, o dia em
 * que a fila passar de 200 o histórico desaparece inteiro, e o histórico que
 * aparece é o das 200 respostas MAIS ANTIGAS, porque a mesma ordem crescente
 * serve as duas metades.
 *
 * Então são duas perguntas diferentes, e cada uma com a sua ordem:
 *
 *   - a FILA é trabalho: as mais antigas primeiro, porque quem esperou mais
 *     merece a vez, e nenhum histórico pode empurrá-la para fora da janela;
 *   - o HISTÓRICO é consulta: as respostas mais recentes primeiro, que é o que
 *     se procura quando se procura uma resposta já dada.
 *
 * Como valores exportados porque é a decisão que o furo exigia, e porque a
 * consulta e o teste não podem divergir quando são o mesmo objeto.
 */

/**
 * O teto da fila. Trezentas dúvidas sem resposta é um problema de agenda, não
 * de tela — e as 300 mais antigas são exatamente as 300 que precisam de mão.
 */
export const TETO_DA_FILA = 300

/** O teto do histórico. Para procurar uma resposta antiga existe a busca. */
export const TETO_DO_HISTORICO = 200

export const FILA_SEM_RESPOSTA = {
  where: { answeredAt: null },
  orderBy: { createdAt: 'asc' },
  take: TETO_DA_FILA,
} as const

export const HISTORICO_RESPONDIDAS = {
  where: { answeredAt: { not: null } },
  orderBy: { answeredAt: 'desc' },
  take: TETO_DO_HISTORICO,
} as const

/**
 * ────────────────────────────────────────────────────────────────────────────
 * O ENDEREÇO DE UMA DÚVIDA.
 *
 * `/duvidas` é uma página só, com todas as respostas e uma âncora por dúvida.
 * Isso serve a quem já está lá e não serve a quem está no Google: cada dúvida
 * é uma busca diferente — "como abrir conta em banco na Irlanda sem comprovante
 * de endereço" não é a mesma pergunta que "o que levar na mala" —, e uma página
 * com trinta respostas disputa as trinta buscas com um título só.
 *
 * O endereço é o texto da pergunta MAIS o id no fim:
 *
 *     /duvidas/como-se-diz-obrigado-na-irlanda-cm3x9ab0001
 *
 * Por que os dois, e não um só:
 *
 *   - só o texto: o professor REVISA a pergunta ao publicar (`publishedText`),
 *     e toda revisão trocaria o endereço de uma página já indexada, já linkada,
 *     já com histórico. Link que morre por causa de uma vírgula;
 *   - só o id: `/duvidas/cm3x9ab0001` não diz nada a ninguém — nem ao leitor
 *     que vê o link, nem à busca, que lê as palavras da URL;
 *   - os dois: a busca lê as palavras, e a página é achada pelo ID. Mudar o
 *     texto muda o endereço bonito e NÃO quebra nada: o id continua no fim, a
 *     página responde, e manda para o endereço novo.
 *
 * Nada disso precisa de coluna nova no banco, e por isso não precisa de
 * migração: o endereço é uma função do que já está guardado.
 */

/** O teto da parte legível. Título de dúvida é frase, não parágrafo. */
export const LIMITE_DO_ENDERECO = 70

/**
 * O texto virado endereço: sem acento, sem maiúscula, sem pontuação.
 *
 * Corta em palavra inteira, nunca no meio: `...sem-comprova` num endereço fica
 * parecendo erro, e é o que um `slice` cru produz.
 */
export function apelidoDoTexto(texto: string): string {
  const cru = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  if (cru.length <= LIMITE_DO_ENDERECO) return cru
  const cortado = cru.slice(0, LIMITE_DO_ENDERECO)
  const ultimo = cortado.lastIndexOf('-')
  return ultimo > 0 ? cortado.slice(0, ultimo) : cortado
}

/** O endereço completo desta dúvida, que é o que a página e o sitemap usam. */
export function enderecoDaDuvida(
  d: Pick<DuvidaGuardada, 'text' | 'publishedText'> & { id: string },
): string {
  const apelido = apelidoDoTexto(perguntaPublica(d))
  // Pergunta só com símbolos, ou escrita em outro alfabeto, deixaria o apelido
  // vazio e o endereço começando com um hífen.
  return apelido ? `${apelido}-${d.id}` : d.id
}

/**
 * O id escondido no fim do endereço.
 *
 * O id do Prisma (`cuid()`) não tem hífen, então o último pedaço é ele — e isso
 * vale para qualquer texto de pergunta, inclusive um que termine em número.
 * Devolve string vazia quando o endereço não traz id nenhum; quem chama trata
 * isso como "não existe", e não como "mostre alguma coisa".
 */
export function idDoEndereco(endereco: string): string {
  const pedacos = decodeURIComponent(endereco).split('-')
  return pedacos[pedacos.length - 1] ?? ''
}

/** O estado da dúvida, para a tela do aluno dizer onde ela está. */
export type EstadoDaDuvida = 'esperando' | 'respondida' | 'publicada'

export function estadoDaDuvida(d: Pick<DuvidaGuardada, 'answer' | 'published'>): EstadoDaDuvida {
  if (d.published && d.answer) return 'publicada'
  if (d.answer) return 'respondida'
  return 'esperando'
}
