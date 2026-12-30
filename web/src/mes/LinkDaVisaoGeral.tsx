import { ChartColumn } from 'lucide-react'
import { Link } from 'react-router'
import styles from './Mes.module.css'
import { useValoresVisiveis } from './valoresVisiveis.ts'

/** Abre a Visão geral (#399). Se os valores do Mês estão escondidos, lá também começam escondidos. */
export function LinkDaVisaoGeral() {
  const { visiveis } = useValoresVisiveis()
  return (
    <Link
      to="/visao-geral"
      state={{ esconderValores: !visiveis }}
      className={styles.visaoGeral}
    >
      <ChartColumn size={18} aria-hidden="true" />
      Visão geral
    </Link>
  )
}
