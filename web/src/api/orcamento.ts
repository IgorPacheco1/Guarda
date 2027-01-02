import type { Mes } from '../formatacao/datas.ts'
import { requisicao } from './cliente.ts'
import type { Orcamento } from './tipos.ts'

/** Orçamento por categoria (#439, ADR-0046). `mes` é "2027-01". */

/** As categorias com limite no mês: o gasto, quanto resta e a situação de cada uma. */
export function buscarOrcamento(mes: Mes): Promise<Orcamento> {
  return requisicao('GET', `/orcamento/${mes}`)
}

const daCategoria = (mes: Mes, categoriaId: string) =>
  `/orcamento/${mes}/categorias/${encodeURIComponent(categoriaId)}`

/** Define o limite do mês em diante, e devolve o orçamento do mês já atualizado. */
export function definirLimite(
  mes: Mes,
  categoriaId: string,
  valor: number,
): Promise<Orcamento> {
  return requisicao('PUT', daCategoria(mes, categoriaId), { corpo: { valor } })
}

/** Tira o limite do mês em diante. Os meses passados continuam com o que tinham. */
export function tirarLimite(mes: Mes, categoriaId: string): Promise<void> {
  return requisicao('DELETE', daCategoria(mes, categoriaId))
}
