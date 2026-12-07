import type { PreviaDaImportacao } from '../api/tipos.ts'
import { formatarData } from '../formatacao/datas.ts'
import styles from './Importacao.module.css'

/** O cabeçalho da revisão (#277): de onde veio o extrato, o período e quantos lançamentos. */
export function ResumoDaPrevia({ previa }: { previa: PreviaDaImportacao }) {
  const quantidade = previa.lancamentos.length
  const periodo =
    previa.de === previa.ate
      ? formatarData(previa.de)
      : `${formatarData(previa.de)} a ${formatarData(previa.ate)}`
  return (
    <p className={styles.resumo}>
      {previa.origem} · {periodo} · {quantidade}{' '}
      {quantidade === 1 ? 'lançamento' : 'lançamentos'}
    </p>
  )
}
