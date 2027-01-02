import { ChartColumn, Target } from 'lucide-react'
import { Link } from 'react-router'
import type { Mes } from '../formatacao/datas.ts'
import styles from './Mes.module.css'
import { useValoresVisiveis } from './valoresVisiveis.ts'

/**
 * Abrem a Visão geral (#399) e Planejar (#440), que vai para o mês aberto. Se os valores do Mês estão
 * escondidos, lá também começam escondidos.
 */
export function LinksDoMes({ mes }: { mes: Mes }) {
  const { visiveis } = useValoresVisiveis()
  const state = { esconderValores: !visiveis }
  return (
    <div className={styles.linksDoMes}>
      <Link to="/visao-geral" state={state} className={styles.linkDoMes}>
        <ChartColumn size={18} aria-hidden="true" />
        Visão geral
      </Link>
      <Link
        to={`/planejar?m=${mes}`}
        state={state}
        className={styles.linkDoMes}
      >
        <Target size={18} aria-hidden="true" />
        Planejar
      </Link>
    </div>
  )
}
