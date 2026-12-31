import type { NoCartao } from '../api/tipos.ts'
import { classeDaCor } from '../categorias/corDaCategoria.ts'
import styles from './Compra.module.css'
import { textoDoCartao } from './parcelas.ts'

/** "Roxinho · 2 de 10", com a cor do cartão, na lista do Mês e na Busca (#407). */
export function MarcaDoCartao({
  cartao,
}: {
  cartao: Pick<NoCartao, 'apelido' | 'cor' | 'parcela' | 'totalDeParcelas'>
}) {
  return (
    <span className={`${styles.marca} ${classeDaCor(cartao.cor)}`}>
      <span className={styles.amostraDaMarca} aria-hidden="true" />
      <span className={styles.textoDaMarca}>{textoDoCartao(cartao)}</span>
    </span>
  )
}
