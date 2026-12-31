import type { ResumoDaFatura, SituacaoDaFatura } from '../api/tipos.ts'
import { mesVizinho, periodoDoMes, type Mes } from '../formatacao/datas.ts'

/**
 * As datas das faturas no app, com as mesmas regras da API (CicloDaFatura e SituacaoDaFatura, ADR-0045).
 * A fatura é identificada pelo mês do **vencimento**. Num mês que não tem o dia, vale o último.
 */
export type Ciclo = { diaFechamento: number; diaVencimento: number }

function noMes(mes: Mes, dia: number): string {
  const ultimoDia = periodoDoMes(mes).ate
  const data = `${mes}-${String(dia).padStart(2, '0')}`
  return data < ultimoDia ? data : ultimoDia
}

export function vencimentoDaFatura(ciclo: Ciclo, fatura: Mes): string {
  return noMes(fatura, ciclo.diaVencimento)
}

/** No próprio mês, se o fechamento vem antes do vencimento (10 e 17); senão, no anterior (28 e 5). */
export function fechamentoDaFatura(ciclo: Ciclo, fatura: Mes): string {
  const noMesmoMes = ciclo.diaFechamento < ciclo.diaVencimento
  return noMes(
    noMesmoMes ? fatura : mesVizinho(fatura, -1),
    ciclo.diaFechamento,
  )
}

/** A fatura de uma compra: a primeira que ainda vai fechar. No dia do fechamento, já é a próxima. */
export function faturaDaCompra(ciclo: Ciclo, data: string): Mes {
  const mes = data.slice(0, 7)
  const doFechamento =
    data < noMes(mes, ciclo.diaFechamento) ? mes : mesVizinho(mes, 1)
  return ciclo.diaFechamento < ciclo.diaVencimento
    ? doFechamento
    : mesVizinho(doFechamento, 1)
}

function situacaoDaFatura(
  ciclo: Ciclo,
  fatura: Mes,
  hoje: string,
  total: number,
  paga: boolean,
): SituacaoDaFatura {
  if (paga) return 'PAGA'
  const aberta = faturaDaCompra(ciclo, hoje)
  if (fatura > aberta) return 'FUTURA'
  if (fatura === aberta) return 'ABERTA'
  return total > 0 && hoje > vencimentoDaFatura(ciclo, fatura)
    ? 'ATRASADA'
    : 'FECHADA'
}

/** Uma fatura como a API devolve na lista de cartões. Usada pela demonstração. */
export function resumoDaFatura(
  ciclo: Ciclo,
  mes: Mes,
  hoje: string,
  total: number,
  paga: boolean,
): ResumoDaFatura {
  return {
    mes,
    fechamento: fechamentoDaFatura(ciclo, mes),
    vencimento: vencimentoDaFatura(ciclo, mes),
    total,
    situacao: situacaoDaFatura(ciclo, mes, hoje, total, paga),
  }
}
