import type { GastoDoDia } from '../api/tipos.ts'
import type { Mes } from '../formatacao/datas.ts'

/**
 * Média diária de gasto do mês (#189). Fica no app, e não na API, porque depende de "hoje" no
 * fuso de quem está usando:
 *
 * - mês passado: o total dividido por todos os dias do mês;
 * - mês atual: o total dividido pelos dias que já passaram (no dia 5, por 5, e não por 30);
 * - mês futuro: não há média (null).
 *
 * A conta é em centavos e arredonda no fim, como o resto do app faz com dinheiro.
 */
export function mediaDiaria(
  total: number,
  diasDoMes: number,
  mes: Mes,
  hoje: string,
): number | null {
  const mesDeHoje = hoje.slice(0, 7)
  if (mes > mesDeHoje) return null
  const dias = mes === mesDeHoje ? Number(hoje.slice(8)) : diasDoMes
  return Math.round((total * 100) / dias) / 100
}

/** O dia com mais gasto. No empate, o primeiro. Sem gasto nenhum, null. */
export function diaDeMaiorGasto(dias: GastoDoDia[]): GastoDoDia | null {
  let maior: GastoDoDia | null = null
  for (const dia of dias) {
    if (dia.total > 0 && (!maior || dia.total > maior.total)) maior = dia
  }
  return maior
}

/**
 * O dia (posição na lista) que fica embaixo do dedo ou do mouse (#397). As barras são estreitas
 * demais para acertar uma por uma, então vale a coluna inteira do dia, e quem passa da ponta do
 * gráfico fica no primeiro ou no último dia.
 */
export function diaNaPosicao(
  x: number,
  grafico: { left: number; width: number },
  quantidade: number,
): number {
  const posicao = Math.floor(((x - grafico.left) / grafico.width) * quantidade)
  return limitar(posicao, quantidade)
}

/**
 * O dia para onde a tecla leva, com o gráfico em foco: setas andam um dia, Page Up e Page Down
 * andam uma semana, Home e End vão para as pontas. Outra tecla: null.
 */
export function diaPelaTecla(
  tecla: string,
  atual: number,
  quantidade: number,
): number | null {
  switch (tecla) {
    case 'ArrowRight':
    case 'ArrowUp':
      return limitar(atual + 1, quantidade)
    case 'ArrowLeft':
    case 'ArrowDown':
      return limitar(atual - 1, quantidade)
    case 'PageUp':
      return limitar(atual + 7, quantidade)
    case 'PageDown':
      return limitar(atual - 7, quantidade)
    case 'Home':
      return 0
    case 'End':
      return quantidade - 1
    default:
      return null
  }
}

function limitar(posicao: number, quantidade: number): number {
  return Math.min(Math.max(posicao, 0), quantidade - 1)
}

/** Se o dia aparece escrito embaixo do gráfico: 1, 5, 10, 15, 20, 25 e o último do mês. */
export function diaNoEixo(dia: number, quantidade: number): boolean {
  if (dia === 1 || dia === quantidade) return true
  return dia % 5 === 0 && dia < quantidade - 1
}
