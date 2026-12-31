/**
 * A barra (posição na lista) que fica embaixo do dedo ou do mouse (#397). As barras são estreitas
 * demais para acertar uma por uma, então vale a coluna inteira, e quem passa da ponta do gráfico
 * fica na primeira ou na última.
 */
export function posicaoNoGrafico(
  x: number,
  grafico: { left: number; width: number },
  quantidade: number,
): number {
  const posicao = Math.floor(((x - grafico.left) / grafico.width) * quantidade)
  return limitar(posicao, quantidade)
}

/**
 * Para onde a tecla leva, com o gráfico em foco: setas andam uma barra, Page Up e Page Down andam
 * um `salto` (uma semana nos dias, um ano nos meses), Home e End vão para as pontas. Outra tecla:
 * null.
 */
export function posicaoPelaTecla(
  tecla: string,
  atual: number,
  quantidade: number,
  salto: number,
): number | null {
  switch (tecla) {
    case 'ArrowRight':
    case 'ArrowUp':
      return limitar(atual + 1, quantidade)
    case 'ArrowLeft':
    case 'ArrowDown':
      return limitar(atual - 1, quantidade)
    case 'PageUp':
      return limitar(atual + salto, quantidade)
    case 'PageDown':
      return limitar(atual - salto, quantidade)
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
