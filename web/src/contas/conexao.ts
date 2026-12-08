import { ErroDaApi } from '../api/cliente.ts'

/** As contas falam direto com o servidor (decisão 8-A do M9): sem internet, a tela avisa. */
export const MENSAGEM_SEM_CONEXAO =
  'Sem conexão. As contas precisam de internet: confira sua conexão e tente de novo.'

/** A mensagem de um erro ao falar com a API das contas, pronta para a tela. */
export function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ErroDaApi) {
    return erro.status === 0 ? MENSAGEM_SEM_CONEXAO : erro.detalhe
  }
  return 'Algo deu errado. Tente de novo.'
}
