import { requisicao } from './cliente.ts'
import type { Cartao, CartaoEnviado } from './tipos.ts'

/** Cartões de crédito (#403, ADR-0045). Falam direto com o servidor. */

const endereco = (id: string) => `/cartoes/${encodeURIComponent(id)}`

/** Todos os cartões, com os arquivados no fim. */
export function listarCartoes(): Promise<Cartao[]> {
  return requisicao('GET', '/cartoes')
}

export function buscarCartao(id: string): Promise<Cartao> {
  return requisicao('GET', endereco(id))
}

export function criarCartao(cartao: CartaoEnviado): Promise<Cartao> {
  return requisicao('POST', '/cartoes', { corpo: cartao })
}

export function atualizarCartao(
  id: string,
  cartao: CartaoEnviado,
): Promise<Cartao> {
  return requisicao('PUT', endereco(id), { corpo: cartao })
}

/** Tira o cartão de uso, ou traz de volta. As compras continuam no histórico. */
export function arquivarCartao(
  id: string,
  arquivado: boolean,
): Promise<Cartao> {
  return requisicao('PUT', `${endereco(id)}/arquivado`, {
    corpo: { arquivado },
  })
}

/** Só dá certo sem compras; com compras, 409. */
export function excluirCartao(id: string): Promise<void> {
  return requisicao('DELETE', endereco(id))
}
