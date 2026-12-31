import { formatarMes } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import { faturaDaCompra, vencimentoDaFatura, type Ciclo } from './ciclo.ts'
import { diaEMes } from './faturas.ts'

export const PARCELAS_MAXIMAS = 24

/**
 * Divide como a API (DivisaoEmParcelas): parcelas iguais, e os centavos que sobram vão na primeira.
 * Tudo em centavos inteiros.
 */
export function dividirEmParcelas(
  centavos: number,
  parcelas: number,
): { primeira: number; outras: number } {
  const outras = Math.floor(centavos / parcelas)
  return { primeira: centavos - outras * (parcelas - 1), outras }
}

/** "À vista" ou "3x de R$ 33,33". */
export function textoDasParcelas(centavos: number, parcelas: number): string {
  if (parcelas === 1) return 'À vista'
  if (centavos === 0) return `${parcelas}x`
  const { outras } = dividirEmParcelas(centavos, parcelas)
  return `${parcelas}x de ${formatarMoeda(outras / 100)}`
}

/** O que vai acontecer com a compra, antes de lançar: a fatura, os meses e os centavos. */
export function explicarCompra(
  ciclo: Ciclo,
  data: string,
  centavos: number,
  parcelas: number,
): string {
  const vence = diaEMes(vencimentoDaFatura(ciclo, faturaDaCompra(ciclo, data)))
  const mes = formatarMes(data.slice(0, 7)).split(' ')[0].toLowerCase()
  if (parcelas === 1) {
    return `Entra na fatura que vence em ${vence} e conta como gasto de ${mes}.`
  }
  const { primeira, outras } = dividirEmParcelas(centavos, parcelas)
  return [
    `A primeira entra na fatura que vence em ${vence}.`,
    `Cada mês conta só a parcela dele, a partir de ${mes}.`,
    outras > 0 &&
      primeira !== outras &&
      `A primeira é de ${formatarMoeda(primeira / 100)} por causa dos centavos.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/** Cada parcela precisa ter pelo menos 1 centavo. */
export function erroDasParcelas(
  centavos: number,
  parcelas: number,
): string | undefined {
  return centavos > 0 && centavos < parcelas
    ? 'O valor é pequeno demais para tantas parcelas.'
    : undefined
}

/** "Roxinho" ou "Roxinho · 2 de 10". */
export function textoDoCartao(cartao: {
  apelido: string
  parcela: number
  totalDeParcelas: number
}): string {
  return cartao.totalDeParcelas === 1
    ? cartao.apelido
    : `${cartao.apelido} · ${cartao.parcela} de ${cartao.totalDeParcelas}`
}
