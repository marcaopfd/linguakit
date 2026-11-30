import { LEGAL } from './legal'

/**
 * Mandar e-mail.
 *
 * O site passou meses sem isto, e a falta aparecia nos lugares errados: quem
 * comprava recebia só o recibo da Kiwify, que não traz o link do curso; quem
 * esquecia a senha dependia de ter guardado um código; e ninguém nunca era
 * avisado de nada.
 *
 * TRÊS REGRAS, e a primeira é a que importa:
 *
 * 1. ISTO NUNCA DERRUBA QUEM CHAMOU. `enviar` não lança, acontece o que
 *    acontecer. O webhook de pagamento chama isto DEPOIS de gravar o dinheiro,
 *    e um provedor de e-mail fora do ar não pode virar um 500 que faz a Kiwify
 *    reenviar o pedido por dez minutos.
 *
 * 2. SEM CONFIGURAÇÃO, NÃO EXISTE. Sem `RESEND_API_KEY` nada é enviado e
 *    nada quebra — o site volta a ser o que era. É o que deixa clonar o
 *    repositório e rodar local sem conta em lugar nenhum.
 *
 * 3. O PROVEDOR É TROCÁVEL. Nenhuma dependência nova: a API do Resend é um
 *    POST. Trocar por outro provedor é mexer só em `despachar`, aqui embaixo.
 *
 * SOBRE O DOMÍNIO DE ENVIO, que é onde isto costuma quebrar: o apex
 * lingua-kit.com.br já tem MX e SPF do Email Routing da Cloudflare, que é
 * como suporte@ chega no Gmail. Só existe UM registro SPF por domínio —
 * sobrescrevê-lo derruba o recebimento, e um segundo torna os dois
 * inválidos. Por isso o envio sai de um SUBDOMÍNIO, com registros próprios,
 * e o Reply-To aponta para o endereço de verdade: quem responder cai na
 * caixa do Marcos pelo caminho que já funciona.
 */

export type Carta = {
  para: string
  assunto: string
  /** A versão em texto. Obrigatória: é o que alguns clientes mostram. */
  texto: string
  /** O HTML. Simples de propósito — e-mail cheio de imagem cai em spam. */
  html: string
}

/** De onde sai. Subdomínio, nunca o apex. Ver o comentário de cima. */
function remetente(): string | null {
  const de = process.env.EMAIL_REMETENTE?.trim()
  return de || null
}

/**
 * Para onde vai a resposta.
 *
 * O endereço de envio é um subdomínio que ninguém lê. Sem Reply-To, responder
 * ao e-mail seria falar com uma parede — e a primeira coisa que alguém faz ao
 * receber "seu acesso está pronto" com algum problema é responder.
 */
function respostaPara(): string | undefined {
  return LEGAL.email || undefined
}

export function envioConfigurado(): boolean {
  return Boolean(process.env.RESEND_API_KEY && remetente())
}

/**
 * Envia, e devolve se conseguiu. Nunca lança.
 *
 * Quem chama pode registrar o `false` se quiser, mas não deve mudar o que
 * responde ao usuário por causa dele: o acesso já foi liberado, e um e-mail
 * que não saiu é um aborrecimento, não um erro de pagamento.
 */
export async function enviar(carta: Carta): Promise<boolean> {
  if (!envioConfigurado()) return false
  try {
    return await despachar(carta)
  } catch {
    return false
  }
}

/** A única parte que conhece o provedor. */
async function despachar(carta: Carta): Promise<boolean> {
  const resposta = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: remetente(),
      to: [carta.para],
      reply_to: respostaPara(),
      subject: carta.assunto,
      text: carta.texto,
      html: carta.html,
    }),
    // Um provedor lento não pode segurar o webhook da Kiwify.
    signal: AbortSignal.timeout(8000),
  })
  return resposta.ok
}

/**
 * O molde de todo e-mail do LinguaKit.
 *
 * Sem imagem, sem logo, sem botão colorido de 60 pixels. Três motivos: e-mail
 * leve chega na caixa de entrada em vez da promoções, o produto é feito por
 * uma pessoa só e soar como newsletter de empresa seria mentir, e um link de
 * texto funciona em todo cliente de e-mail que existe.
 */
export function moldar(corpo: string): string {
  return `<!doctype html>
<html lang="pt-BR"><body style="margin:0;padding:24px;background:#f4f4ec;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#14170f;line-height:1.6">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e0e0d3;border-radius:14px;padding:28px">
${corpo}
<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #e0e0d3;font-size:12px;color:#656b5b">
${LEGAL.produto} — ${LEGAL.responsavel}, ${LEGAL.localidade}.<br>
Dúvida ou problema? Responda este e-mail.
</p>
</div></body></html>`
}

/** Escapa o que vem do banco antes de entrar no HTML. */
export function seguro(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
