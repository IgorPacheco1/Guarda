import { mesVizinho, type Mes } from '../formatacao/datas.ts'
import { faturaDaCompra, type Ciclo } from './ciclo.ts'

/**
 * As faturas que a API aceita para uma compra (#404): a que sai do dia do fechamento, a anterior e a
 * próxima, porque os bancos variam. A `gravada` também entra, se nada que decide a fatura mudou: ela pode
 * ser outra quando o dia de fechamento do cartão foi trocado depois da compra.
 */
export function faturasPossiveis(
  ciclo: Ciclo,
  data: string,
  gravada: Mes | null,
): Mes[] {
  const calculada = faturaDaCompra(ciclo, data)
  const possiveis = new Set([
    mesVizinho(calculada, -1),
    calculada,
    mesVizinho(calculada, 1),
  ])
  if (gravada) possiveis.add(gravada)
  return [...possiveis].sort()
}
