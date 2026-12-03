/**
 * Para onde mandar alguém depois de entrar.
 *
 * `?from=` vem da URL, ou seja, de quem montou o link. Sem conferir, um
 * `/login?from=https://site-falso.com` levava o professor para fora do
 * domínio logo depois de ele digitar a senha — que é exatamente o momento em
 * que ele está disposto a digitá-la de novo numa tela parecida. Isso é
 * phishing com a nossa própria página servindo de porta.
 *
 * `//evil.com` tem de cair junto: o navegador lê isso como endereço absoluto
 * com o mesmo protocolo, e um `startsWith('/')` sozinho deixa passar. O mesmo
 * para `/\\evil.com`, que alguns navegadores normalizam para `//`.
 */
export function destinoSeguro(bruto: string | null | undefined, padrao = '/painel'): string {
  if (!bruto || !bruto.startsWith('/')) return padrao
  if (bruto.startsWith('//') || bruto.startsWith('/\\')) return padrao
  return bruto
}
