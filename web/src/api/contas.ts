import { requisicao } from './cliente.ts'
import type { Conta, ContaEnviada, Periodo, Vencimento } from './tipos.ts'

/**
 * Contas a pagar e a receber (#305, ADR-0039). Tudo aqui fala direto com o servidor: sem
 * internet, não dá (decisão 8-A do M9; offline fica para o M10).
 */

export function listarContas(): Promise<Conta[]> {
  return requisicao('GET', '/contas')
}

export function buscarConta(id: string): Promise<Conta> {
  return requisicao('GET', `/contas/${encodeURIComponent(id)}`)
}

export function criarConta(conta: ContaEnviada): Promise<Conta> {
  return requisicao('POST', '/contas', { corpo: conta })
}

export function atualizarConta(
  id: string,
  conta: ContaEnviada,
): Promise<Conta> {
  return requisicao('PUT', `/contas/${encodeURIComponent(id)}`, {
    corpo: conta,
  })
}

/** Exclui a conta. Os lançamentos que ela já gerou ficam. */
export function excluirConta(id: string): Promise<void> {
  return requisicao('DELETE', `/contas/${encodeURIComponent(id)}`)
}

/**
 * Os vencimentos do período, com a situação de cada um. As atrasadas de antes de `de` (até 1 ano)
 * também vêm. O período vai até 2 anos.
 */
export function listarVencimentos({ de, ate }: Periodo): Promise<Vencimento[]> {
  return requisicao('GET', '/contas/vencimentos', { parametros: { de, ate } })
}
