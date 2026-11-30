import type { Metadata } from 'next'

/**
 * O título desta tela.
 *
 * Mora num layout de segmento, e não na página, porque a página é componente
 * de CLIENTE — e componente de cliente não exporta `metadata`. As duas formas
 * estão nos docs do Next; esta não mexe em nada do que já funciona.
 *
 * Sem isto a página herdava o padrão do layout raiz, que até 30/11/2026 dizia
 * "LinguaKit — Brazilian Portuguese" em inglês. Era a pior das quatro: é para cá que aponta o comentário fixado do
 * YouTube, então o link mais compartilhado do produto se anunciava como
 * plataforma de português para estrangeiros.
 */
export const metadata: Metadata = {
  title: 'Teste de nível de inglês e português — LinguaKit',
  description: '30 questões, cerca de 10 minutos, e você sai com o seu nível do A1 ao C2 e o curso aberto na unidade certa. Grátis e sem cartão.',
  alternates: { canonical: '/test' },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
