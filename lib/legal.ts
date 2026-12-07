/**
 * Quem responde pelo site, num lugar só.
 *
 * As quatro páginas legais leem daqui. Trocar o e-mail de contato ou o nome
 * do responsável é mexer neste arquivo, não em quatro textos — e assim eles
 * não podem discordar entre si, que é o jeito clássico de uma política de
 * privacidade ficar errada.
 *
 * O que está vazio está vazio de propósito: a página se vira sem o dado em
 * vez de mostrar um "[preencher]" para o visitante.
 */

import { SITE_URL } from './site'

export const LEGAL = {
  produto: 'LinguaKit',
  site: SITE_URL,

  /**
   * O responsável pelo site, como pessoa física.
   *
   * Confira se é assim que você quer aparecer — é o nome que o visitante lê
   * e o que dá sentido aos Termos.
   */
  responsavel: 'Marcos Dias',

  /**
   * Cidade e país do DOMICÍLIO de quem responde pelo site. Não é endereço de
   * cobrança, e não é onde o responsável está fisicamente.
   *
   * Dizia 'Dublin, Irlanda' até 07/12/2026, e estava enganoso. O Marcos mora
   * em Dublin E é residente no Brasil, com domicílio em Salvador — as duas
   * coisas são verdade ao mesmo tempo, e esta linha quer a segunda. Ela existe
   * para o consumidor brasileiro saber onde está o fornecedor contra quem ele
   * reclamaria; quem vende para brasileiro, domiciliado no Brasil, não se
   * apresenta como estando na Irlanda.
   *
   * Não troque de volta ao descobrir que ele mora em Dublin: eu confundi
   * "mora em Dublin" com "é residente na Irlanda" duas vezes nesta mesma
   * conversa, e é o erro natural de quem lê só uma das duas frases.
   */
  localidade: 'Salvador, Bahia, Brasil',

  /**
   * CPF ou CNPJ de quem vende, e o endereço comercial.
   *
   * O Decreto 7.962/2013, art. 2º, I e II, manda o site de comércio
   * eletrônico trazer em local de destaque o nome empresarial e o número de
   * inscrição no CPF ou CNPJ, e o endereço físico e eletrônico. Não é
   * recomendação: é a regra que o Procon cobra, e ela existe para que o
   * consumidor saiba contra quem reclamar.
   *
   * Vêm do ambiente, e não do código, porque são dados pessoais do
   * responsável e este repositório é lido por mais gente do que o site. Nulos
   * até alguém preencher: a página omite a linha em vez de mostrar um
   * "[preencher]" para o cliente — mas a omissão é uma pendência legal, não
   * um estado final.
   *
   * ARMADILHA, medida em 07/12/2026: `/termos`, `/privacidade` e `/reembolso`
   * são páginas ESTÁTICAS, geradas no build. O que fica assado nelas é o que
   * o ambiente do BUILD tinha. Preencher a variável na Vercel não muda a
   * página no ar — é preciso publicar de novo depois. Foi assim que eu
   * descobri: meu build local não tinha `LINGUAKIT_SUPORTE` e o HTML saiu sem
   * a linha de e-mail, enquanto a página no ar mostrava o endereço.
   */
  documento: process.env.LINGUAKIT_DOCUMENTO ?? null,
  enderecoComercial: process.env.LINGUAKIT_ENDERECO ?? null,

  /**
   * O e-mail de contato. Enquanto for nulo, as páginas dizem que o canal
   * ainda está sendo montado em vez de apontar para um endereço que não
   * existe. Vem de LINGUAKIT_SUPORTE, a mesma variável que a tela de "já
   * paguei e não liberou" usa.
   */
  email: process.env.LINGUAKIT_SUPORTE ?? null,

  /**
   * Quem processa o pagamento. Importa nas três páginas: é a Kiwify quem
   * vende formalmente, emite a nota e opera o estorno — o site aqui não vê
   * cartão nenhum.
   */
  pagamento: {
    nome: 'Kiwify',
    site: 'https://kiwify.com.br',
  },

  /**
   * A data que aparece como "atualizado em". Mexeu no texto, mexa aqui —
   * uma política com data velha é uma política em que ninguém confia.
   */
  atualizadoEm: '2026-12-03',
} as const

/** A data no formato que o leitor brasileiro espera. */
export function dataPorExtenso(iso: string): string {
  const [ano, mes, dia] = iso.split('-').map(Number)
  const meses = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
  ]
  return `${dia} de ${meses[mes - 1]} de ${ano}`
}

/**
 * A identificação do fornecedor, nas linhas que o Decreto 7.962/2013 pede.
 *
 * Devolve só o que existe. Enquanto `LINGUAKIT_DOCUMENTO` e
 * `LINGUAKIT_ENDERECO` não estiverem no ambiente, a lista vem curta — e é
 * isso que a página mostra, porque inventar um CNPJ é pior do que não ter.
 */
export function identificacaoDoFornecedor(): { rotulo: string; valor: string }[] {
  const linhas: { rotulo: string; valor: string }[] = [
    { rotulo: 'Responsável', valor: LEGAL.responsavel },
  ]
  if (LEGAL.documento) linhas.push({ rotulo: 'CPF/CNPJ', valor: LEGAL.documento })
  if (LEGAL.enderecoComercial) linhas.push({ rotulo: 'Endereço', valor: LEGAL.enderecoComercial })
  else linhas.push({ rotulo: 'Localidade', valor: LEGAL.localidade })
  if (LEGAL.email) linhas.push({ rotulo: 'E-mail', valor: LEGAL.email })
  return linhas
}
