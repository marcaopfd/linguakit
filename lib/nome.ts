/**
 * O nome que o aluno escolheu ser chamado.
 *
 * Em arquivo próprio, e não dentro de lib/student-auth.ts, por uma razão de
 * fronteira: a tela da Conta é componente de CLIENTE, e student-auth importa
 * `crypto` e `NextRequest`. Puxar a constante de lá para o navegador
 * funciona por sorte do empacotador — e sorte de empacotador é o tipo de
 * coisa que quebra numa atualização, longe de quem escreveu.
 *
 * Aqui não há nada de servidor, então as duas pontas podem ler o mesmo
 * limite e a mesma limpeza.
 */

/** O teto do nome. Generoso para nome composto, finito para o banco. */
export const LIMITE_NOME = 60

/**
 * Limpa o nome, ou devolve null se não sobrar nada.
 *
 * É só o apelido da saudação — "Olá, X" — então a régua é curta de
 * propósito: qualquer coisa que a pessoa reconheça como ela serve, inclusive
 * apelido e nome de uma letra só. O que não serve é vazio, e o que não cabe
 * é cortado em vez de recusado.
 *
 * Espaço em excesso vira um espaço: quem cola de outro lugar traz quebra de
 * linha e tabulação junto, e uma saudação com três espaços no meio é
 * descuido visível.
 */
export function limparNome(bruto: unknown): string | null {
  if (typeof bruto !== 'string') return null
  const limpo = bruto.replace(/\s+/g, ' ').trim()
  if (!limpo) return null
  return limpo.slice(0, LIMITE_NOME)
}
