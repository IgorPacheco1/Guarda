import { Eye, EyeOff } from 'lucide-react'
import styles from './Mes.module.css'
import { useValoresVisiveis } from './valoresVisiveis.ts'

/** O botão que esconde e mostra os valores da tela (#188). */
export function BotaoDoOlho() {
  const { visiveis, alternar } = useValoresVisiveis()
  const Olho = visiveis ? Eye : EyeOff
  return (
    <button
      type="button"
      className={styles.olho}
      aria-label="Esconder valores"
      aria-pressed={!visiveis}
      onClick={alternar}
    >
      <Olho size={20} aria-hidden="true" />
    </button>
  )
}
