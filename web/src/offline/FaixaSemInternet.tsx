import { CloudOff } from 'lucide-react'
import styles from './Offline.module.css'
import { useSemInternet } from './estado.ts'
import { textoDaFaixa } from './textoDaFaixa.ts'

/**
 * A faixa do topo do Mês, da Busca e das Contas quando os dados vêm da cópia do aparelho (#336,
 * protótipo "Mês sem internet"). Some sozinha quando a API volta a responder.
 */
export function FaixaSemInternet() {
  const estado = useSemInternet()
  if (!estado.semInternet) return null
  return (
    <p className={styles.faixa} role="status">
      <CloudOff size={18} aria-hidden="true" />
      <span>{textoDaFaixa(estado.info.geradaEm)}</span>
    </p>
  )
}
