'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { avisarPixel } from '@/components/PixelDoMeta'

/**
 * Os dois eventos de funil que acontecem na página de vendas.
 *
 * Ela é um componente de servidor, e eventos de pixel são do navegador —
 * então os dois pedaços que precisam de clique e de montagem moram aqui, e
 * só eles. O resto da página continua sendo HTML entregue pronto.
 *
 * Por que nesta página e não na tela de planos: o `fbq` manda a URL junto
 * com todo evento, e a tela de planos mora em `/learn/<id>/assinar`, onde o
 * `<id>` é credencial. Ver o comentário no botão de lá.
 */

/**
 * "A pessoa leu a oferta."
 *
 * `ViewContent` é o evento que o Meta usa para montar o público de quem se
 * interessou — é dele que sai o remarketing, e sem ele a única audiência
 * possível é "todo mundo que clicou no anúncio", que é cara e rasa.
 */
export function VendoAOferta({ nome }: { nome: string }) {
  useEffect(() => {
    avisarPixel('ViewContent', nome)
  }, [nome])

  return null
}

/**
 * O botão de assinar, que também diz ao Meta que alguém decidiu comprar.
 *
 * `Lead` aqui quer dizer o que ele quer dizer: a pessoa viu o preço e
 * clicou. É o último sinal de intenção que acontece num endereço público —
 * depois dele vem o cadastro, a tela de planos e o domínio da Kiwify.
 */
export function BotaoDeAssinar({ href, children, nome, style, className }: {
  href: string
  children: React.ReactNode
  nome: string
  style?: React.CSSProperties
  className?: string
}) {
  return (
    <Link
      href={href}
      className={className}
      style={style}
      onClick={() => avisarPixel('Lead', nome)}
    >
      {children}
    </Link>
  )
}
