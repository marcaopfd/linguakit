import { moldar, seguro, type Carta } from '../email'
import { SITE_URL } from '../site'

/**
 * "Seu acesso está pronto."
 *
 * Este e-mail NÃO é um recibo. A Kiwify já manda o recibo, com valor, nota e
 * dados da compra — repetir aquilo seria mandar duas vezes a mesma coisa e
 * treinar a pessoa a não abrir o que vem daqui.
 *
 * O que o recibo da Kiwify não tem, e é a única razão deste e-mail existir:
 * O LINK DO CURSO. Quem compra fica com a confirmação de que pagou e sem
 * saber onde entrar — e o endereço /learn/<id> não se adivinha.
 *
 * Escrito em primeira pessoa porque o produto é de uma pessoa só. Soar como
 * "equipe de atendimento" seria a primeira mentira que esta conta conta.
 */

export type DadosDoAcesso = {
  nome: string
  studentId: string
  /** 'monthly' | 'annual'. Qualquer outra coisa é tratada como mensal. */
  plano: string
  /** Quando renova. Nulo quando a Kiwify não mandou data. */
  renovaEm?: Date | string | null
}

export function acessoLiberado({ nome, studentId, plano, renovaEm }: DadosDoAcesso): Carta {
  const primeiro = (nome || '').trim().split(/\s+/)[0] || 'Olá'
  const link = `${SITE_URL}/learn/${studentId}`
  const anual = plano === 'annual'
  const ate = renovaEm ? new Date(renovaEm).toLocaleDateString('pt-BR') : null

  const linhaDaRenovacao = ate
    ? `Seu plano ${anual ? 'anual' : 'mensal'} renova em ${ate}. Para cancelar, é pela Kiwify, e o acesso continua até essa data — você não perde o que já pagou.`
    : `Para cancelar, é pela Kiwify, e o acesso continua até o fim do período que você já pagou.`

  const texto = [
    `${primeiro}, está liberado.`,
    '',
    'As trilhas de viagem e de morar fora, as conversas, o kit de bolso e as quarenta músicas já estão abertos na sua conta.',
    '',
    'Seu curso:',
    link,
    '',
    'Se você ainda não fez o teste de nível, comece por ele — o curso abre na unidade certa em vez de você adivinhar por onde entrar.',
    '',
    linhaDaRenovacao,
    '',
    'Qualquer coisa, responda este e-mail. Quem lê sou eu.',
    '',
    'Marcos',
  ].join('\n')

  const html = moldar(`
<p style="margin:0 0 16px;font-size:20px;font-weight:700;letter-spacing:-0.02em">${seguro(primeiro)}, está liberado.</p>
<p style="margin:0 0 16px;font-size:15px">As trilhas de viagem e de morar fora, as conversas, o kit de bolso e as quarenta músicas já estão abertos na sua conta.</p>
<p style="margin:0 0 20px;font-size:15px">
  <a href="${link}" style="color:#14170f;font-weight:700">Abrir o meu curso</a><br>
  <span style="font-size:13px;color:#656b5b;word-break:break-all">${link}</span>
</p>
<p style="margin:0 0 16px;font-size:15px">Se você ainda não fez o teste de nível, comece por ele — o curso abre na unidade certa em vez de você adivinhar por onde entrar.</p>
<p style="margin:0 0 16px;font-size:13px;color:#3a3f33">${seguro(linhaDaRenovacao)}</p>
<p style="margin:0;font-size:15px">Qualquer coisa, responda este e-mail. Quem lê sou eu.<br>Marcos</p>`)

  return {
    para: '',
    assunto: `${primeiro}, seu acesso ao LinguaKit está pronto`,
    texto,
    html,
  }
}
