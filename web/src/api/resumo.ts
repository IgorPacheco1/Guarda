import { requisicao } from './cliente.ts'
import type { Periodo, Resumo, ResumoDiario, ResumoMensal } from './tipos.ts'

/**
 * Total, quantidade e percentual de cada categoria no período, com receitas e despesas
 * separadas (#95). Como o saldo, vem calculado pela API: o app não faz conta com dinheiro.
 */
export function buscarResumo(periodo: Periodo): Promise<Resumo> {
  return requisicao('GET', '/resumo', { parametros: periodo })
}

/**
 * Despesas de cada dia do período, para o gráfico de gasto por dia do Mês (#189). O período tem
 * no máximo 31 dias. A média diária fica com o app (mes/gastoPorDia.ts), que sabe que dia é hoje.
 */
export function buscarResumoDiario(periodo: Periodo): Promise<ResumoDiario> {
  return requisicao('GET', '/resumo/diario', { parametros: periodo })
}

/**
 * Receitas, despesas e saldo de cada mês, para a Visão geral (#398). Até 120 meses. Sem `de`, a API
 * começa no mês do primeiro lançamento da pessoa e diz na resposta qual foi.
 */
export function buscarResumoMensal(periodo: {
  de?: string
  ate: string
}): Promise<ResumoMensal> {
  return requisicao('GET', '/resumo/mensal', { parametros: periodo })
}
