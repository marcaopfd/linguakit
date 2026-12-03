/**
 * JSON-LD que não vira código.
 *
 * O PROBLEMA: `<script type="application/ld+json">` é um bloco de texto que
 * o navegador fecha na PRIMEIRA ocorrência de `</script`, sem ligar para
 * aspas nem para JSON. Então `JSON.stringify(obj)` jogado ali dentro é
 * seguro só enquanto nada no objeto contém essa sequência.
 *
 * E em `/duvidas` havia: a página monta um FAQPage com as perguntas que os
 * ALUNOS escreveram. Uma pergunta com `</script><script>…` fechava a tag e
 * abria outra — código de estranho rodando na nossa página, para todo mundo
 * que abrisse a lista, com a sessão de quem estivesse logado à mão. É XSS
 * armazenado, e o caminho de entrada era um formulário público.
 *
 * A SAÍDA: escapar `<`, `>` e `&` como `\uXXXX`. JSON aceita essa forma, o
 * `JSON.parse` do navegador devolve exatamente o mesmo texto, e nenhuma
 * sequência que o parser de HTML reconheça sobrevive. Escapar só `</script`
 * resolveria o caso de hoje e deixaria `<!--`, que também fecha o bloco.
 *
 * U+2028 e U+2029 entram junto: são quebras de linha para o JavaScript e
 * ainda derrubam parsers antigos, apesar de serem legais em JSON desde a
 * ES2019.
 */

export function jsonLdSeguro(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
