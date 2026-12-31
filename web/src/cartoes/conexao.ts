import { ErroDaApi } from '../api/cliente.ts'

export const MENSAGEM_SEM_CONEXAO =
  'Sem conexão. Os cartões precisam de internet: confira sua conexão e tente de novo.'

/** A mensagem de um erro ao falar com a API dos cartões, pronta para a tela. */
export function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ErroDaApi) {
    return erro.status === 0 ? MENSAGEM_SEM_CONEXAO : erro.detalhe
  }
  return 'Algo deu errado. Tente de novo.'
}
