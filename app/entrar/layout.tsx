import type { Metadata } from 'next'

/**
 * O título desta tela.
 *
 * Mora num layout de segmento, e não na página, porque a página é componente
 * de CLIENTE — e componente de cliente não exporta `metadata`. As duas formas
 * estão nos docs do Next; esta não mexe em nada do que já funciona.
 *
 * Sem isto a página herdava o padrão do layout raiz, que até 30/11/2026 dizia
 * "LinguaKit — Brazilian Portuguese" em inglês. Esta é a porta de quem já é aluno.
 */
export const metadata: Metadata = {
  title: 'Entrar — LinguaKit',
  description: 'Continue de onde você parou no curso.',
  alternates: { canonical: '/entrar' },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
