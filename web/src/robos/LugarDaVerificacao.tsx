import type { RefObject } from 'react'
import autenticacao from '../sessao/Autenticacao.module.css'

/**
 * Onde a proteção contra robôs aparece (#366). Quase sempre fica vazio: o Turnstile só mostra algo
 * quando precisa de um toque da pessoa, e aí o texto explica o que é.
 */
export function LugarDaVerificacao({
  lugar,
  pedindo,
}: {
  lugar: RefObject<HTMLDivElement | null>
  pedindo: boolean
}) {
  return (
    <div className={autenticacao.verificacao}>
      <div role="status">
        {pedindo && (
          <p className={autenticacao.aviso}>
            Confirme abaixo que você é uma pessoa para continuar.
          </p>
        )}
      </div>
      <div ref={lugar} />
    </div>
  )
}
