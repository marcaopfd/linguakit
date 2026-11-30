import type { Metadata } from 'next'

/**
 * O título desta tela.
 *
 * Mora num layout de segmento, e não na página, porque a página é componente
 * de CLIENTE — e componente de cliente não exporta `metadata`. As duas formas
 * estão nos docs do Next; esta não mexe em nada do que já funciona.
 *
 * Sem isto a página herdava o padrão do layout raiz, que até 30/11/2026 dizia
 * "LinguaKit — Brazilian Portuguese" em inglês. Esta é a tela onde a conta nasce.
 */
export const metadata: Metadata = {
  title: 'Criar minha conta — LinguaKit',
  description: 'A conta guarda o seu progresso e é por ela que o plano chega quando você assina. Leva dez segundos e não pede cartão.',
  alternates: { canonical: '/cadastro' },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
