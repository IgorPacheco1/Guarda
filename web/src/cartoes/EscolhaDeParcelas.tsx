import { Minus, Plus } from 'lucide-react'
import lancamento from '../lancamento/Lancamento.module.css'
import styles from './Compra.module.css'
import { PARCELAS_MAXIMAS, textoDasParcelas } from './parcelas.ts'

type Props = {
  parcelas: number
  aoMudar: (parcelas: number) => void
  centavos: number
  /** O que vai acontecer com a compra (`explicarCompra`). */
  explicacao: string
  erro?: string
}

/** "Em quantas vezes?" (#407): − e +, com o valor de cada parcela e a fatura em que ela entra. */
export function EscolhaDeParcelas({
  parcelas,
  aoMudar,
  centavos,
  explicacao,
  erro,
}: Props) {
  return (
    <fieldset className={styles.parcelas}>
      <legend className={lancamento.somenteParaLeitor}>
        Em quantas vezes?
      </legend>
      <p className={lancamento.rotulo} aria-hidden="true">
        Em quantas vezes?
      </p>
      <div className={styles.contador}>
        <button
          type="button"
          className={styles.passo}
          aria-label="Uma parcela a menos"
          disabled={parcelas === 1}
          onClick={() => aoMudar(parcelas - 1)}
        >
          <Minus size={20} aria-hidden="true" />
        </button>
        <strong className={styles.vezes} role="status">
          {textoDasParcelas(centavos, parcelas)}
        </strong>
        <button
          type="button"
          className={styles.passo}
          aria-label="Uma parcela a mais"
          disabled={parcelas === PARCELAS_MAXIMAS}
          onClick={() => aoMudar(parcelas + 1)}
        >
          <Plus size={20} aria-hidden="true" />
        </button>
      </div>
      <p className={lancamento.mensagem}>{explicacao}</p>
      {erro && <p className={lancamento.erroDoCampo}>{erro}</p>}
    </fieldset>
  )
}
