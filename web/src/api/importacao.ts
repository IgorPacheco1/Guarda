import { requisicao } from './cliente.ts'
import type { Mes } from '../formatacao/datas.ts'
import type {
  ImportacaoConcluida,
  LancamentoImportado,
  PreviaDaImportacao,
} from './tipos.ts'

/**
 * As colunas de um CSV que o servidor não reconheceu (#274), indicadas pela pessoa. Começam em 0.
 * `despesaNegativa`: a despesa vem com sinal de menos (o comum na conta).
 */
export type ColunasIndicadas = {
  data: number
  descricao: number
  valor: number
  despesaNegativa: boolean
}

/** A fatura em que o arquivo entra (#410). Sem ela, é o extrato da conta. */
export type FaturaDoArquivo = { cartaoId: string; fatura: Mes }

/**
 * Manda o extrato para a prévia (#275): o servidor lê, sugere as categorias e marca os
 * duplicados, sem gravar nada. Um CSV desconhecido volta como `ErroDaApi` 422, com as
 * `primeirasLinhas` para a tela de indicar as colunas.
 */
export function fazerPrevia(
  arquivo: File,
  colunas?: ColunasIndicadas,
  naFatura?: FaturaDoArquivo | null,
): Promise<PreviaDaImportacao> {
  const formulario = new FormData()
  formulario.append('arquivo', arquivo)
  if (colunas) {
    formulario.append('colunaData', String(colunas.data))
    formulario.append('colunaDescricao', String(colunas.descricao))
    formulario.append('colunaValor', String(colunas.valor))
    formulario.append('despesaNegativa', String(colunas.despesaNegativa))
  }
  if (naFatura) {
    formulario.append('cartaoId', naFatura.cartaoId)
    formulario.append('fatura', naFatura.fatura)
  }
  return requisicao('POST', '/importacoes/previa', { corpo: formulario })
}

/** Salva os lançamentos revisados (#276), numa transação só. */
export function confirmarImportacao(
  lancamentos: LancamentoImportado[],
  naFatura?: FaturaDoArquivo | null,
): Promise<ImportacaoConcluida> {
  return requisicao('POST', '/importacoes', {
    corpo: { lancamentos, ...naFatura },
  })
}
