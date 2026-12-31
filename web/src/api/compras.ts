import { requisicao } from './cliente.ts'
import type { Compra, CompraEditada, NovaCompra } from './tipos.ts'

/** Compras no cartão, à vista e parceladas (#404, ADR-0045). */

const endereco = (id: string) => `/cartoes/compras/${encodeURIComponent(id)}`

/**
 * Lança a compra: um lançamento por parcela, todos ou nenhum. O `id` vem do aparelho, para reenviar sem
 * duplicar, e é também o id do lançamento da primeira parcela.
 */
export function lancarCompra(
  cartaoId: string,
  nova: NovaCompra & { id: string },
  opcoes: { tempoLimiteMs?: number } = {},
): Promise<Compra> {
  return requisicao(
    'POST',
    `/cartoes/${encodeURIComponent(cartaoId)}/compras`,
    { corpo: nova, ...opcoes },
  )
}

export function buscarCompra(id: string): Promise<Compra> {
  return requisicao('GET', endereco(id))
}

/** Edita a compra inteira, com todas as parcelas. */
export function atualizarCompra(
  id: string,
  editada: CompraEditada,
): Promise<Compra> {
  return requisicao('PUT', endereco(id), { corpo: editada })
}

/** Exclui a compra inteira, com todas as parcelas. */
export function excluirCompra(id: string): Promise<void> {
  return requisicao('DELETE', endereco(id))
}
