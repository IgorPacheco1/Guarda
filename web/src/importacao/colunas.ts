import type { ColunasIndicadas } from '../api/importacao.ts'

/** "A", "B", ... "Z", "AA": como a planilha chama as colunas. */
export function letraDaColuna(indice: number): string {
  const letra = String.fromCharCode(65 + (indice % 26))
  return indice < 26
    ? letra
    : letraDaColuna(Math.floor(indice / 26) - 1) + letra
}

const PARECE_DATA = /^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/
const PARECE_VALOR = /^[-+(]?\s?(R\$)?\s?\d[\d.,]*\)?$/

/**
 * Um palpite das colunas, para a pessoa só conferir: a data é a primeira célula que parece uma
 * data; o valor, a última que parece um número; a descrição, a primeira que sobra.
 */
export function palpiteDasColunas(
  amostra: string[],
): Omit<ColunasIndicadas, 'despesaNegativa'> {
  const indices = amostra.map((_, indice) => indice)
  const data = indices.find((i) => PARECE_DATA.test(amostra[i].trim())) ?? 0
  const valor =
    indices.findLast(
      (i) => i !== data && PARECE_VALOR.test(amostra[i].trim()),
    ) ??
    indices.findLast((i) => i !== data) ??
    0
  const descricao = indices.find((i) => i !== data && i !== valor) ?? 0
  return { data, descricao, valor }
}
