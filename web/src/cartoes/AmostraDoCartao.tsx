import { classeDaCor } from '../categorias/corDaCategoria.ts'
import styles from './Compra.module.css'

/** O retângulo na cor do cartão, no lugar do ícone da categoria (#409). Sempre com o apelido ao lado. */
export function AmostraDoCartao({ cor }: { cor: string }) {
  return (
    <span
      className={`${styles.amostraNaLista} ${classeDaCor(cor)}`}
      aria-hidden="true"
    />
  )
}
