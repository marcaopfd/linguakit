/**
 * O lado do convite de compra que roda no navegador.
 *
 * Separado de lib/compra.ts de propósito: aquele importa `crypto` e guarda o
 * segredo, e importá-lo num componente de cliente derruba o build. Aqui não
 * entra segredo nenhum, e nada daqui AUTORIZA coisa alguma — quem decide de
 * quem é a compra é o servidor, com `emailDaCompra`.
 */
/**
 * O e-mail que a TELA pode mostrar, sem conferir assinatura.
 *
 * A tela de cadastro é componente de cliente e não tem o segredo. Mostrar o
 * e-mail de um token mexido não entrega nada — quem mexeu já sabia o que
 * escreveu —, e quem decide de quem é a compra é o servidor, com
 * `emailDaCompra`. Isto é só para o campo não aparecer vazio.
 *
 * `atob`, e não `Buffer`: esta roda no NAVEGADOR. `Buffer` não existe lá, e o
 * erro apareceria só em produção, na tela de quem acabou de pagar.
 */
export function emailParaMostrar(token: string | null | undefined): string | null {
  if (!token) return null
  const cru = token.split('.')[0]
  if (!cru) return null
  try {
    const base64 = cru.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = atob(base64 + '='.repeat((4 - base64.length % 4) % 4))
    // Volta de bytes para texto, para e-mail com acento não virar lixo.
    const email = decodeURIComponent(
      Array.from(bytes, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
    )
    return email.includes('@') && email.length <= 254 ? email : null
  } catch {
    return null
  }
}
