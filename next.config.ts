import type { NextConfig } from 'next'

/**
 * Os cabeçalhos de segurança.
 *
 * O que vale mais aqui é o `Referrer-Policy` em `/learn`: a URL do portal é
 * `/learn/<id>`, e esse id é a CREDENCIAL do aluno — "hoje este link é o seu
 * único jeito de voltar". Toda vez que ele clica num link de dentro da aula
 * (o vídeo do YouTube, a Kiwify, uma página nossa), o navegador manda a
 * página de origem no `Referer`. Com o padrão da web isso significa entregar
 * o link de acesso do aluno para o YouTube e para qualquer destino —
 * registrado no log de um terceiro, e suficiente para entrar na conta dele.
 *
 * `no-referrer` ali corta isso. No resto do site vale
 * `strict-origin-when-cross-origin`, que é o padrão moderno e ainda serve
 * para a atribuição.
 *
 * Os outros três são baratos e conhecidos: HSTS para não haver primeira
 * visita em http, `nosniff` para o navegador não adivinhar tipo de arquivo,
 * e `DENY` de iframe para ninguém embutir a tela de login num site próprio e
 * colher clique.
 *
 * `poweredByHeader: false` tira o `X-Powered-By: Next.js`. Não é defesa — é
 * só não anunciar a versão do que se está rodando.
 */
const SEGURANCA = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
]

const nextConfig: NextConfig = {
  serverExternalPackages: ['@prisma/client', '@react-pdf/renderer'],
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: SEGURANCA },
      // As telas que levam credencial na URL. A regra mais específica tem de
      // vir depois: a última que casa é a que vale.
      ...['/learn/:path*', '/painel/:path*', '/students/:path*'].map(source => ({
        source,
        headers: [...SEGURANCA.filter(h => h.key !== 'Referrer-Policy'), { key: 'Referrer-Policy', value: 'no-referrer' }],
      })),
    ]
  },
}

export default nextConfig
