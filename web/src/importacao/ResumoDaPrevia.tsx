import type { PreviaDaImportacao } from '../api/tipos.ts'
import { formatarData } from '../formatacao/datas.ts'
import { textoDoDestino, type Destino } from './destino.ts'
import styles from './Importacao.module.css'

/** O cabeçalho da revisão (#277): de onde veio o extrato, o período e quantos lançamentos. */
export function ResumoDaPrevia({
  previa,
  destino,
}: {
  previa: PreviaDaImportacao
  destino: Destino | null
}) {
  const quantidade = previa.lancamentos.length
  const periodo =
    previa.de === previa.ate
      ? formatarData(previa.de)
      : `${formatarData(previa.de)} a ${formatarData(previa.ate)}`
  return (
    <p className={styles.resumo}>
      {destino ? textoDoDestino(destino) : previa.origem} · {periodo} ·{' '}
      {quantidade} {quantidade === 1 ? 'lançamento' : 'lançamentos'}
    </p>
  )
}
