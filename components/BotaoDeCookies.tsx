'use client'

import { useState } from 'react'
import { CHAVE_DO_CONSENTIMENTO, EVENTO_DE_REVISAO } from '@/lib/consentimento'

/**
 * "Alterar minha escolha de cookies", na política de privacidade.
 *
 * A LGPD exige que revogar o consentimento seja tão fácil quanto dá-lo (art.
 * 8º, §5º). A política dizia que dava para mudar de ideia e mandava a pessoa
 * limpar os dados do site nas configurações do navegador — o que ninguém faz,
 * e que de quebra derruba o login dela. Na prática, o "não" era irrevogável
 * para quem tinha dito "sim".
 *
 * Aqui o registro é apagado e o banner volta, na mesma página, sem recarregar
 * e sem levar o resto junto.
 *
 * O botão aparece mesmo sem pixel configurado: ele não sabe, nem precisa
 * saber, se há rastreador no ar. O que ele garante é que a escolha guardada
 * neste navegador deixou de existir, e isso é verdade dos dois jeitos.
 */
export function BotaoDeCookies() {
  const [feito, setFeito] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.removeItem(CHAVE_DO_CONSENTIMENTO)
          } catch {
            /* armazenamento bloqueado: não havia escolha guardada para apagar */
          }
          window.dispatchEvent(new Event(EVENTO_DE_REVISAO))
          setFeito(true)
        }}
        style={{
          minHeight: 44, padding: '.6rem 1.1rem', borderRadius: 999,
          border: '1.5px solid var(--ink)', background: 'var(--surface)',
          color: 'var(--ink)', font: 'inherit', fontSize: 14, fontWeight: 650,
          cursor: 'pointer',
        }}
      >
        Alterar minha escolha de cookies
      </button>

      {feito && (
        <p role="status" style={{ marginTop: '.75rem' }}>
          Pronto: a escolha guardada neste navegador foi apagada. Se houver
          cookie de anúncio no ar, o aviso volta a aparecer para você responder
          de novo.
        </p>
      )}
    </>
  )
}
