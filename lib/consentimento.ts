/**
 * O consentimento para rastreamento de anúncio.
 *
 * Existe porque o site passou a ter pixel do Meta. Antes não tinha nada, e a
 * política de privacidade dizia isso com todas as letras — era verdade e era
 * um diferencial. Agora que deixou de ser, a LGPD pede base legal para o
 * tratamento, e para marketing a base é o consentimento: livre, informado e
 * REVOGÁVEL (art. 8º, §5º).
 *
 * Três regras que isto implementa, e que não são detalhe:
 *
 *   1. NADA carrega antes do "sim". Não existe "aceito ao continuar
 *      navegando": silêncio não é consentimento.
 *   2. Recusar é tão fácil quanto aceitar — um clique, no mesmo lugar, com o
 *      mesmo peso visual. Botão de recusa escondido é consentimento viciado.
 *   3. Dá para mudar de ideia depois, e a política diz onde.
 *
 * A escolha fica em `localStorage`, e aqui isso é o certo: perguntar de novo
 * a cada visita seria cansar a pessoa até ela clicar em "aceitar" para o
 * banner sumir, que é outra forma de consentimento viciado.
 */

export const CHAVE_DO_CONSENTIMENTO = 'lk_consentimento'

/**
 * O aviso de "quero responder de novo".
 *
 * A terceira regra lá de cima — dá para mudar de ideia depois — estava só na
 * prosa da política: ela mandava a pessoa limpar o armazenamento do navegador
 * pelas configurações, o que na prática ninguém faz, e que de quebra apaga o
 * login. Revogar tem que ser tão fácil quanto consentir (art. 8º, §5º).
 *
 * O botão da política apaga a escolha e dispara isto; o banner escuta e
 * reaparece, sem recarregar a página.
 */
export const EVENTO_DE_REVISAO = 'lk:rever-consentimento'

/**
 * A versão do que está sendo consentido.
 *
 * Se um dia entrar outra ferramenta de rastreamento, este número sobe e todo
 * mundo é perguntado de novo — porque o "sim" foi dado para o pixel do Meta,
 * e não para o que vier depois dele.
 */
export const VERSAO = 1

export type Resposta = 'aceito' | 'recusado'

export type Registro = {
  resposta: Resposta
  versao: number
  /** ISO. Um consentimento sem data não prova nada. */
  em: string
}

export type Estado = Resposta | 'nao-perguntado'

/**
 * Lê o que está guardado.
 *
 * Qualquer coisa estranha — JSON quebrado, versão antiga, resposta que não
 * reconhecemos — volta como `nao-perguntado`. Na dúvida, não rastreia e
 * pergunta de novo: errar para o lado de não carregar o pixel custa um
 * dado; errar para o outro lado custa a confiança de quem disse não.
 */
export function lerEstado(cru: string | null | undefined): Estado {
  if (!cru) return 'nao-perguntado'
  try {
    const r = JSON.parse(cru) as Partial<Registro>
    if (r.versao !== VERSAO) return 'nao-perguntado'
    if (r.resposta === 'aceito' || r.resposta === 'recusado') return r.resposta
    return 'nao-perguntado'
  } catch {
    return 'nao-perguntado'
  }
}

export function registrar(resposta: Resposta, agora: Date = new Date()): Registro {
  return { resposta, versao: VERSAO, em: agora.toISOString() }
}

/** Se o pixel pode carregar. Só o "sim" explícito abre. */
export function podeRastrear(estado: Estado): boolean {
  return estado === 'aceito'
}

/** Se o banner deve aparecer. */
export function devePerguntar(estado: Estado): boolean {
  return estado === 'nao-perguntado'
}
