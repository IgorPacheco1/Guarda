import type { TipoCategoria } from '../api/tipos.ts'

/**
 * O tipo pedido no endereço do Lançar (#311): `?tipo=despesa` ou `?tipo=receita`, usados pelos
 * atalhos do ícone do app. Qualquer outro valor (ou nenhum) não pede nada: a tela segue como sempre.
 */
export function tipoPedido(valor: string | null): TipoCategoria | null {
  if (valor === 'despesa') return 'DESPESA'
  if (valor === 'receita') return 'RECEITA'
  return null
}
