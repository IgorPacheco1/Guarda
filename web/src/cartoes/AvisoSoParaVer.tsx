import { CloudOff } from 'lucide-react'
import contas from '../contas/Contas.module.css'
import styles from './Cartoes.module.css'

/** Sem internet, os cartões e as faturas são só para ver (#411). */
export function AvisoSoParaVer({ children }: { children: string }) {
  return (
    <div className={styles.soParaVer}>
      <p className={contas.avisoSemInternet}>
        <CloudOff size={18} aria-hidden="true" />
        {children}
      </p>
    </div>
  )
}
