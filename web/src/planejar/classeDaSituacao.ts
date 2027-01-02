import type { CategoriaNoOrcamento } from '../api/tipos.ts'
import styles from './Planejar.module.css'

const CLASSES = {
  DENTRO: styles.dentro,
  PERTO_DO_LIMITE: styles.perto,
  PASSOU: styles.passou,
}

/** A cor da situação, para a barra e o texto de dentro. Por classe, e não `style` (CSP). */
export function classeDaSituacao(
  situacao: CategoriaNoOrcamento['situacao'],
): string {
  return CLASSES[situacao]
}
