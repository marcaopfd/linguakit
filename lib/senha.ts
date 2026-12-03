/**
 * O tamanho que uma senha pode ter.
 *
 * Em arquivo próprio, e não dentro de lib/student-auth.ts, pela mesma razão
 * de fronteira de lib/nome.ts: as telas de cadastro e de conta são
 * componentes de CLIENTE, e student-auth importa `crypto` e `NextRequest`.
 * Aqui não há nada de servidor, então as duas pontas leem a mesma régua.
 *
 * O MÍNIMO é o de sempre, oito.
 *
 * O MÁXIMO não existia, e é o que importa aqui. `verifyPassword` chama
 * `scryptSync` — SÍNCRONO — na string que chegou do navegador, e um handler
 * de rota do App Router não tem limite de tamanho de corpo por padrão. Quem
 * mandasse uma "senha" de alguns megabytes fazia o servidor derivar um hash
 * dela com o laço de eventos parado; algumas requisições assim em paralelo e
 * o site inteiro engasga, inclusive para quem está estudando. Não é roubo de
 * nada, é só deixar o produto fora do ar de graça.
 *
 * Cento e vinte e oito é folgado para qualquer gerenciador de senhas (os
 * padrões ficam entre 16 e 32) e curto o bastante para o custo ser fixo.
 */

export const MINIMO_DA_SENHA = 8
export const LIMITE_DA_SENHA = 128

export function senhaServe(bruta: unknown): bruta is string {
  return typeof bruta === 'string'
    && bruta.length >= MINIMO_DA_SENHA
    && bruta.length <= LIMITE_DA_SENHA
}

export const RECADO_DA_SENHA =
  `A senha precisa ter de ${MINIMO_DA_SENHA} a ${LIMITE_DA_SENHA} caracteres.`

export const RECADO_DA_SENHA_NOVA =
  `A nova senha precisa ter de ${MINIMO_DA_SENHA} a ${LIMITE_DA_SENHA} caracteres.`
