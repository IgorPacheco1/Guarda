import { ErroDaApi } from '../api/cliente.ts'
import { mensagemDeFalha } from '../sessao/mensagens.ts'

/** O tamanho máximo do extrato, o mesmo do servidor (#275, ADR-0038). */
export const TAMANHO_MAXIMO = 2 * 1024 * 1024

/**
 * A mensagem de uma falha da importação. Sem conexão, diz que precisa de internet; o resto
 * (arquivo grande, tipo não aceito, extrato com problema, limite de envios) vem do servidor,
 * já em português e dizendo o que fazer.
 */
export function mensagemDaImportacao(erro: unknown): string {
  if (erro instanceof ErroDaApi && erro.status === 0) {
    return 'Sem conexão. A importação precisa de internet: confira a conexão e tente de novo.'
  }
  return mensagemDeFalha(erro)
}

/** Confere o arquivo antes de mandar, para não gastar um envio à toa. O servidor confere de novo. */
export function problemaNoArquivo(arquivo: File): string | undefined {
  if (arquivo.size === 0) return 'O arquivo está vazio.'
  if (arquivo.size > TAMANHO_MAXIMO) {
    return 'O extrato pode ter até 2 MB. Baixe um período menor no app do banco.'
  }
  return undefined
}

/** O 422 da prévia: um CSV que o servidor não reconheceu, com as primeiras linhas. */
export function ehCsvNaoReconhecido(erro: unknown): erro is ErroDaApi {
  return (
    erro instanceof ErroDaApi &&
    erro.status === 422 &&
    erro.primeirasLinhas.length > 0
  )
}
