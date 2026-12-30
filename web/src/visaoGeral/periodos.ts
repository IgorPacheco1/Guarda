import type { TotalDoMes } from '../api/tipos.ts'
import {
  formatarMes,
  mesVizinho,
  periodoDoMes,
  type Mes,
} from '../formatacao/datas.ts'

/** Os períodos da Visão geral (#399). No endereço: /visao-geral?p=ano. */
export type OpcaoDePeriodo = 'seis' | 'ano' | 'tudo'

export function opcaoValida(texto: string | null): texto is OpcaoDePeriodo {
  return texto === 'seis' || texto === 'ano' || texto === 'tudo'
}

/**
 * Que dias somar. Vai sempre até o fim do mês atual: um lançamento de um mês futuro (uma parcela,
 * por exemplo) ainda não aconteceu e não entra. "Tudo" vai sem o começo, que a API descobre pelo
 * primeiro lançamento da pessoa.
 */
export function periodoDaOpcao(
  opcao: OpcaoDePeriodo,
  mesDeHoje: Mes,
): { de?: string; ate: string } {
  const { ate } = periodoDoMes(mesDeHoje)
  if (opcao === 'tudo') return { ate }
  const primeiro =
    opcao === 'seis' ? mesVizinho(mesDeHoje, -5) : `${mesDeHoje.slice(0, 4)}-01`
  return { de: `${primeiro}-01`, ate }
}

/** Como o período aparece no meio da frase: "Sobrou em 2026", "Sobrou desde agosto de 2025". */
export function periodoPorExtenso(
  opcao: OpcaoDePeriodo,
  meses: TotalDoMes[],
): string {
  const primeiro = meses[0].mes
  if (opcao === 'seis') return 'nos últimos 6 meses'
  if (opcao === 'ano') return `em ${primeiro.slice(0, 4)}`
  return `desde ${formatarMes(primeiro).toLowerCase()}`
}

/**
 * Quanto a pessoa gasta por mês, em média. Só contam os meses que já acabaram, porque o atual ainda
 * está pela metade e puxaria a média para baixo; e só do primeiro mês com lançamento em diante,
 * para os meses de antes de usar o app não contarem como "gastou zero". Sem nenhum mês assim, null.
 */
export function mediaPorMes(
  meses: TotalDoMes[],
  mesDeHoje: Mes,
): number | null {
  const comeco = meses.findIndex((m) => m.receitas > 0 || m.despesas > 0)
  if (comeco < 0) return null
  const acabados = meses.slice(comeco).filter(({ mes }) => mes < mesDeHoje)
  if (acabados.length === 0) return null
  const centavos = acabados.reduce(
    (soma, { despesas }) => soma + Math.round(despesas * 100),
    0,
  )
  return Math.round(centavos / acabados.length) / 100
}

/** O mês com mais gasto (no empate, o primeiro). Null se só um mês, ou nenhum, teve gasto. */
export function mesMaisCaro(meses: TotalDoMes[]): TotalDoMes | null {
  const comGasto = meses.filter(({ despesas }) => despesas > 0)
  if (comGasto.length < 2) return null
  return comGasto.reduce((maior, mes) =>
    mes.despesas > maior.despesas ? mes : maior,
  )
}
