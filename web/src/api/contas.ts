import { baixarArquivo, requisicao, type ArquivoBaixado } from './cliente.ts'
import type {
  Conta,
  ContaEnviada,
  PagamentoEnviado,
  Periodo,
  Transacao,
  Vencimento,
} from './tipos.ts'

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

/**
 * Paga ou recebe um vencimento (#303): cria o lançamento no Mês e devolve ele. Vencimento já pago
 * dá 409; data que não é vencimento da conta, 400.
 */
export function pagarConta(
  contaId: string,
  pagamento: PagamentoEnviado,
): Promise<Transacao> {
  return requisicao(
    'POST',
    `/contas/${encodeURIComponent(contaId)}/pagamentos`,
    {
      corpo: pagamento,
    },
  )
}

/** Desfaz o pagamento: apaga o lançamento, e o vencimento volta a ficar em aberto. */
export function desfazerPagamento(
  contaId: string,
  vencimento: string,
): Promise<void> {
  return requisicao(
    'DELETE',
    `/contas/${encodeURIComponent(contaId)}/pagamentos/${encodeURIComponent(vencimento)}`,
  )
}

/** O que a pessoa escolhe em "Adicionar ao calendário" (#310). */
export type OpcoesDoCalendario = {
  aPagar: boolean
  aReceber: boolean
  valorNoTitulo: boolean
  detalhes: boolean
  nome: string
}

/**
 * O arquivo `.ics` das contas em aberto, para o calendário do aparelho (#304, ADR-0040). Gerado na
 * hora pelo servidor, com as opções da pessoa.
 */
export function baixarCalendario(
  opcoes: OpcoesDoCalendario,
): Promise<ArquivoBaixado> {
  const tipos = [opcoes.aPagar && 'PAGAR', opcoes.aReceber && 'RECEBER']
    .filter(Boolean)
    .join(',')
  return baixarArquivo('/contas/calendario.ics', {
    tipos,
    valorNoTitulo: String(opcoes.valorNoTitulo),
    detalhes: String(opcoes.detalhes),
    nome: opcoes.nome.trim() || undefined,
  })
}
