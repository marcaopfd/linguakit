/**
 * O código de um arquivo, sem a prosa.
 *
 * Vários testes aqui medem o CÓDIGO de uma rota lendo o arquivo — "esta rota
 * chama o portão", "esta constante não voltou". Ler o arquivo inteiro faz o
 * teste medir também os comentários, e isso já deu falso positivo e falso
 * negativo neste projeto:
 *
 *   - `lib/musicas/resumo.ts` foi acusado de expor `perguntas`: a palavra
 *     estava no comentário que EXPLICA por que as perguntas não entram ali;
 *   - um `expect(...).not.toContain('name.trim()')` passou a falhar porque a
 *     linha que o substituiu CITA o código antigo ao dizer o que mudou.
 *
 * Nos dois casos o código estava certo e o teste, errado. Teste que lê prosa
 * não mede código. Estava duplicado em dois arquivos de teste; agora é um.
 */
export function semComentarios(texto: string): string {
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
}
