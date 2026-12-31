import { requisicao } from './cliente.ts'
import type {
  Cartao,
  CartaoEnviado,
  Fatura,
  FaturaDoPeriodo,
  Periodo,
} from './tipos.ts'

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

const enderecoDaFatura = (id: string, mes: string) =>
  `${endereco(id)}/faturas/${encodeURIComponent(mes)}`

/** Uma fatura com as compras. `mes` é o do vencimento ("2027-01"). */
export function buscarFatura(id: string, mes: string): Promise<Fatura> {
  return requisicao('GET', enderecoDaFatura(id, mes))
}

/**
 * Marca a fatura como paga. Não cria lançamento nem muda o saldo. Marcar de novo confirma o total de
 * agora, numa fatura que mudou depois de paga.
 */
export function pagarFatura(
  id: string,
  mes: string,
  pagaEm: string,
): Promise<Fatura> {
  return requisicao('PUT', `${enderecoDaFatura(id, mes)}/pagamento`, {
    corpo: { pagaEm },
  })
}

export function desfazerPagamentoDaFatura(
  id: string,
  mes: string,
): Promise<void> {
  return requisicao('DELETE', `${enderecoDaFatura(id, mes)}/pagamento`)
}

/**
 * As faturas que vencem no período, dos cartões que aparecem nas próximas contas (#409). As atrasadas de
 * antes de `de` (até 1 ano) também vêm, como nos vencimentos das contas.
 */
export function listarFaturasDoPeriodo({
  de,
  ate,
}: Periodo): Promise<FaturaDoPeriodo[]> {
  return requisicao('GET', '/cartoes/faturas', { parametros: { de, ate } })
}
