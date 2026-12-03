'use client'

import { useEffect } from 'react'
import { CHAVE_DA_ORIGEM, lerDaUrl, lerGuardado, limparReferencia, type Registro } from '@/lib/origem'

/**
 * Lembra de onde esta visita veio, para o cadastro poder contar depois.
 *
 * Roda em toda página porque o anúncio pode apontar para qualquer uma — a
 * landing, a home, uma dúvida respondida —, e a pessoa se cadastra noutra.
 * Sem isto, a UTM morre no primeiro clique interno e todo cadastro vira
 * "direto".
 *
 * PRIMEIRO TOQUE VENCE: havendo origem guardada e dentro do prazo, a
 * segunda não sobrescreve. Quem chega pelo anúncio e depois clica num link
 * do Instagram dentro do site é crédito do anúncio, que foi quem apresentou
 * o produto.
 *
 * TRINTA DIAS, em `localStorage`. Era a aba, e o porquê da troca está no
 * cabeçalho de `lib/origem.ts`: a venda que acontece na terceira visita era
 * contada como "direto", e é com esse número que o anúncio é desligado ou
 * mantido. O registro expira sozinho e não guarda identificador nenhum.
 *
 * SEM UTM, VALE O SITE DE ONDE VEIO — só o host (`instagram.com`), nunca a
 * URL inteira, que costuma trazer a busca feita e às vezes um identificador
 * do outro site junto.
 *
 * Não desenha nada e não bloqueia nada. Se o navegador recusar o
 * armazenamento (janela anônima com tudo travado), o cadastro só não saberá
 * a origem, e o site funciona igual.
 */
export function GuardaAOrigem() {
  useEffect(() => {
    try {
      if (lerGuardado(localStorage.getItem(CHAVE_DA_ORIGEM))) return

      const daUrl = lerDaUrl(window.location.href)
      const referencia = limparReferencia(document.referrer, window.location.hostname)
      if (!daUrl && !referencia) return

      const registro: Registro = {
        origem: daUrl?.origem ?? null,
        campanha: daUrl?.campanha ?? null,
        conteudo: daUrl?.conteudo ?? null,
        referencia,
        em: new Date().toISOString(),
      }
      localStorage.setItem(CHAVE_DA_ORIGEM, JSON.stringify(registro))
    } catch {
      /* armazenamento bloqueado: segue sem origem */
    }
  }, [])

  return null
}

/** O que o formulário manda junto no cadastro. Nulo quando não há nada. */
export function origemGuardada(): unknown {
  try {
    return lerGuardado(localStorage.getItem(CHAVE_DA_ORIGEM))
  } catch {
    return null
  }
}
