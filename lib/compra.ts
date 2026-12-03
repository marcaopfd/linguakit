import 'server-only'
import { createHmac, timingSafeEqual } from 'crypto'

/**
 * O convite de quem pagou e ainda não tem conta.
 *
 * O FURO QUE ISTO FECHA: o checkout da Kiwify só aparece para quem já tem
 * conta, mas o link dele é uma URL — ele circula. Quem comprasse por fora
 * caía no pior lugar do fluxo inteiro: o webhook guardava o aviso sem dono, a
 * Kiwify mandava o recibo (que não tem link do curso), e o site não dizia
 * nada. Dinheiro entrando e silêncio saindo. A pessoa tinha que ADIVINHAR que
 * precisava criar uma conta, e criá-la com exatamente o mesmo e-mail.
 *
 * Então o aviso sem dono passa a gerar um convite, e o convite carrega o
 * e-mail da compra assinado. Por que assinado, se o e-mail não é segredo — ele
 * está na caixa de entrada de quem recebeu: porque o servidor usa o e-mail DO
 * TOKEN, e não o que vier no formulário. É o que fecha o erro de digitação,
 * que é o mesmo erro que `linkDoCheckout` evita na ida. Campo travado na tela
 * é só desenho; o token é o que vale.
 *
 * PRAZO: trinta dias. Um link destes some na caixa de entrada e reaparece
 * meses depois, encaminhado. Vencido, ele não quebra nada — a tela volta a
 * ser o cadastro normal, e "já paguei e não liberou" continua existindo.
 *
 * O QUE ELE NÃO É: prova de que a pessoa é dona daquela caixa. Hoje o site não
 * confirma e-mail em cadastro nenhum, então quem soubesse o e-mail de um
 * comprador já podia criar a conta antes dele, com ou sem isto. Esse é outro
 * problema, maior, e fingir que um HMAC o resolve seria pior do que não ter.
 *
 * `server-only` porque aqui mora o segredo. A tela de cadastro precisa apenas
 * LER o e-mail do token para preencher o campo, e para isso existe
 * lib/compra-no-navegador.ts, sem `crypto` e sem segredo — importar este
 * arquivo num componente de cliente derrubaria o build, que é o ponto da
 * barreira.
 */

const DIAS = 30

function segredo(): string | null {
  return process.env.SESSION_SECRET || null
}

function assinar(corpo: string, chave: string): string {
  return createHmac('sha256', chave).update(corpo).digest('base64url')
}

/** O token do convite, ou nulo quando não há segredo configurado. */
export function tokenDaCompra(email: string, agora: Date = new Date()): string | null {
  const chave = segredo()
  if (!chave || !email) return null
  const corpo = `${Buffer.from(email, 'utf8').toString('base64url')}.${agora.getTime() + DIAS * 86400000}`
  return `${corpo}.${assinar(corpo, chave)}`
}

/**
 * O e-mail de dentro do token, se ele confere e não venceu.
 *
 * Nulo em qualquer dúvida. Quem chama trata nulo como "não veio convite" e
 * segue o cadastro normal — nunca como erro na cara da pessoa.
 */
export function emailDaCompra(token: string | null | undefined, agora: Date = new Date()): string | null {
  const chave = segredo()
  if (!chave || !token) return null

  const partes = token.split('.')
  if (partes.length !== 3) return null
  const [cru, prazo, assinatura] = partes

  const esperada = Buffer.from(assinar(`${cru}.${prazo}`, chave))
  const veio = Buffer.from(assinatura)
  if (esperada.length !== veio.length || !timingSafeEqual(esperada, veio)) return null

  const vence = Number(prazo)
  if (!Number.isFinite(vence) || vence <= agora.getTime()) return null

  const email = Buffer.from(cru, 'base64url').toString('utf8')
  return email.includes('@') ? email : null
}
