import { useMemo, useState } from 'react'
import { useLocation } from 'react-router'
import { lerEsconderValores } from '../preferencias/esconderValores.ts'
import type { ValoresVisiveis } from './valoresVisiveis.ts'

/**
 * O olho de uma tela (#188), para pôr no `ContextoDosValores`. Começa fechado se a pessoa ligou "Esconder
 * valores" ou se veio de uma tela com ele fechado (`state={{ esconderValores: true }}` no link).
 */
export function useValoresDaTela(): ValoresVisiveis {
  const { state } = useLocation()
  const [visiveis, setVisiveis] = useState(
    () =>
      !(state as { esconderValores?: boolean } | null)?.esconderValores &&
      !lerEsconderValores(),
  )
  return useMemo(
    () => ({ visiveis, alternar: () => setVisiveis((v) => !v) }),
    [visiveis],
  )
}
