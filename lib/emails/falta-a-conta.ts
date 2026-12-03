import { moldar, seguro, type Carta } from '../email'
import { SITE_URL } from '../site'

/**
 * "Recebi o seu pagamento — falta criar a conta."
 *
 * O e-mail do pior caso do fluxo: alguém pagou por um link de checkout que
 * circulou, sem nunca ter passado pelo site. O aviso da Kiwify chega sem dono,
 * fica guardado esperando, e antes disto NADA era dito a essa pessoa. Ela
 * ficava com o recibo da Kiwify, que não tem link do curso, e com a tarefa de
 * adivinhar que precisava criar uma conta — e criá-la com exatamente o mesmo
 * e-mail, senão o pagamento não a encontrava.
 *
 * O link leva o e-mail da compra assinado dentro (lib/compra.ts), então a
 * conta nasce casada com o pagamento sem a pessoa ter que digitar nada certo.
 *
 * Primeira pessoa, como todo e-mail daqui: o produto é de uma pessoa só.
 */

export function faltaAConta({ convite, plano }: {
  /** O token de lib/compra.ts. Sem ele o link vira o cadastro comum. */
  convite: string | null
  /** 'annual' | 'monthly'. Só muda uma palavra no texto. */
  plano: string
}): Carta {
  const link = convite
    ? `${SITE_URL}/cadastro?compra=${encodeURIComponent(convite)}`
    : `${SITE_URL}/cadastro`
  const qual = plano === 'annual' ? 'anual' : 'mensal'

  const texto = [
    'Recebi o seu pagamento. Obrigado de verdade.',
    '',
    `Falta uma coisa só: a conta. O seu plano ${qual} está aqui esperando por ela — assim que você criar, ele entra sozinho, e as trilhas, as conversas, o kit de bolso e as quarenta músicas abrem na hora.`,
    '',
    'Criar a minha conta:',
    link,
    '',
    'Esse link já sabe o e-mail da sua compra, então não precisa se preocupar em digitar igual. Leve um minuto: é nome, e-mail, senha e qual curso você quer.',
    '',
    'Se alguma coisa der errado, responda este e-mail. Quem lê sou eu.',
    '',
    'Marcos',
  ].join('\n')

  const html = moldar(`
<p style="margin:0 0 16px;font-size:20px;font-weight:700;letter-spacing:-0.02em">Recebi o seu pagamento. Obrigado de verdade.</p>
<p style="margin:0 0 16px;font-size:15px">Falta uma coisa só: a conta. O seu plano ${seguro(qual)} está aqui esperando por ela — assim que você criar, ele entra sozinho, e as trilhas, as conversas, o kit de bolso e as quarenta músicas abrem na hora.</p>
<p style="margin:0 0 20px;font-size:15px">
  <a href="${link}" style="color:#14170f;font-weight:700">Criar a minha conta</a><br>
  <span style="font-size:13px;color:#656b5b;word-break:break-all">${link}</span>
</p>
<p style="margin:0 0 16px;font-size:15px">Esse link já sabe o e-mail da sua compra, então não precisa se preocupar em digitar igual. Leve um minuto: é nome, e-mail, senha e qual curso você quer.</p>
<p style="margin:0;font-size:15px">Se alguma coisa der errado, responda este e-mail. Quem lê sou eu.<br>Marcos</p>`)

  return {
    para: '',
    assunto: 'Recebi o seu pagamento — falta criar a sua conta',
    texto,
    html,
  }
}
