import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'url'

export default defineConfig({
  resolve: {
    alias: {
      // Mirrors the "@/*" path alias in tsconfig.json.
      '@': fileURLToPath(new URL('./', import.meta.url)),
      // `server-only` existe para QUEBRAR o build quando um componente de
      // cliente importa um módulo de servidor — é o que impede o conteúdo
      // pago de voltar para o navegador (ver lib/trilhas/resumo.ts). Fora do
      // Next não há cliente nem servidor, e o pacote resolve pela entrada
      // que lança sempre. `empty.js` é a entrada que o próprio pacote
      // publica para o lado do servidor, e é a que vale aqui: o teste roda
      // em node, e todo módulo marcado assim é de servidor por definição.
      'server-only': fileURLToPath(new URL('./node_modules/server-only/empty.js', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
