import { ErroDaApi } from '../api/cliente.ts'

/** A mensagem de um erro ao falar com a API das metas, pronta para a tela. */
export function mensagemDoErro(erro: unknown): string {
  if (!(erro instanceof ErroDaApi)) return 'Algo deu errado. Tente de novo.'
  return erro.status === 0
    ? 'Sem conexão. As metas precisam de internet: confira sua conexão e tente de novo.'
    : erro.detalhe
}
