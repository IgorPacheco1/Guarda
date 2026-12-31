import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import type { FaturaDoPeriodo } from '../api/tipos.ts'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'

/**
 * Leva à tela da fatura (#409), lembrando de onde a pessoa veio e se os valores estão escondidos. Sem
 * `mes`, a tela abre a que falta pagar ou a aberta.
 */
export function LinkDaFatura({
  fatura,
  className,
  rotulo,
  children,
}: {
  fatura: Pick<FaturaDoPeriodo, 'cartaoId'> & { mes?: string }
  className?: string
  rotulo?: string
  children: ReactNode
}) {
  const { pathname, search } = useLocation()
  const { visiveis } = useValoresVisiveis()
  return (
    <Link
      to={`/cartoes/${fatura.cartaoId}${fatura.mes ? `?fatura=${fatura.mes}` : ''}`}
      state={{ voltarPara: pathname + search, esconderValores: !visiveis }}
      className={className}
      aria-label={rotulo}
    >
      {children}
    </Link>
  )
}
