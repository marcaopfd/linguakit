'use client'

import { useEffect } from 'react'
import { CHAVE_DA_ORIGEM, lerDaUrl } from '@/lib/origem'

/**
 * Lembra de onde esta visita veio, para o cadastro poder contar depois.
 *
 * Roda em toda página porque o anúncio pode apontar para qualquer uma — a
 * landing, a home, uma dúvida respondida —, e a pessoa se cadastra noutra.
 * Sem isto, a UTM morre no primeiro clique interno e todo cadastro vira
 * "direto".
 *
 * PRIMEIRO TOQUE VENCE: se já houver origem guardada nesta visita, a
 * segunda não sobrescreve. Quem chega pelo anúncio e depois clica num link
 * do Instagram dentro do site é crédito do anúncio, que foi quem apresentou
 * o produto.
 *
 * `sessionStorage`, nunca `localStorage`: morre quando a aba fecha. Cobre o
 * caso que importa sem plantar um identificador que segue a pessoa por
 * meses — e é por isso que isto não depende do banner de consentimento.
 *
 * Não desenha nada e não bloqueia nada. Se o navegador recusar o
 * armazenamento (janela anônima com tudo travado), o cadastro só não saberá
 * a origem, e o site funciona igual.
 */
export function GuardaAOrigem() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(CHAVE_DA_ORIGEM)) return
      const achada = lerDaUrl(window.location.href)
      if (!achada) return
      sessionStorage.setItem(CHAVE_DA_ORIGEM, JSON.stringify(achada))
    } catch {
      /* armazenamento bloqueado: segue sem origem */
    }
  }, [])

  return null
}

/** O que o formulário manda junto no cadastro. Vazio quando não há nada. */
export function origemGuardada(): unknown {
  try {
    const cru = sessionStorage.getItem(CHAVE_DA_ORIGEM)
    return cru ? JSON.parse(cru) : null
  } catch {
    return null
  }
}
