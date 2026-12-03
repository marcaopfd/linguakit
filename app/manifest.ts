import type { MetadataRoute } from 'next'

/**
 * Lets a learner keep LinguaKit on their phone's home screen.
 *
 * `display: standalone` opens it without the browser chrome, which on iOS is
 * what makes it feel like an app rather than a bookmark.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'LinguaKit',
    short_name: 'LinguaKit',
    description: 'Português e inglês, no seu ritmo.',
    start_url: '/entrar',
    display: 'standalone',
    /*
     * As duas cores do site, e não duas parecidas.
     *
     * Estavam em #faf7f0 e #1a1814 — bege e marrom, de uma paleta que o
     * site não usa mais. `--cream` é #f4f4ec e `--panel` é #12150f, os dois
     * em app/globals.css. A diferença aparece onde ela é mais visível: a
     * barra de endereço no Android e a tela de abertura de quem instalou o
     * atalho piscavam numa cor que não é a do produto.
     */
    background_color: '#f4f4ec',
    theme_color: '#12150f',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
