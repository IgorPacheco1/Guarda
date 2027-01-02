import { buscarResumo } from '../api/resumo.ts'
import type { Resumo } from '../api/tipos.ts'
import { mesVizinho, periodoDoMes, type Mes } from '../formatacao/datas.ts'

export type GastoAnterior = {
  meses: { mes: Mes; total: number }[]
  media: number
}

/** Os resumos dos 3 meses que já acabaram, do mais antigo para o mais novo. */
export function buscarMesesAnteriores(mesDeHoje: Mes): Promise<Resumo[]> {
  return Promise.all(
    [-3, -2, -1].map((n) =>
      buscarResumo(periodoDoMes(mesVizinho(mesDeHoje, n))),
    ),
  )
}

/**
 * Quanto a pessoa gastou na categoria nesses meses, e a média, para ajudar a escolher o limite. Os meses
 * de antes do primeiro lançamento dela ficam de fora: contariam como "gastou zero". Sem nenhum gasto na
 * categoria, null.
 */
export function gastoNaCategoria(
  resumos: Resumo[],
  categoriaId: string,
): GastoAnterior | null {
  const comeco = resumos.findIndex(
    ({ receitas, despesas }) => receitas.total > 0 || despesas.total > 0,
  )
  if (comeco < 0) return null
  const meses = resumos.slice(comeco).map(({ de, despesas }) => ({
    mes: de.slice(0, 7),
    total: despesas.categorias.find((c) => c.id === categoriaId)?.total ?? 0,
  }))
  const centavos = meses.reduce(
    (soma, { total }) => soma + Math.round(total * 100),
    0,
  )
  if (centavos === 0) return null
  return { meses, media: Math.round(centavos / meses.length) / 100 }
}
