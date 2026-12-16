import { ErroDaApi } from '../api/cliente.ts'
import { ErroForaDaCopia } from '../offline/comCopia.ts'

/** As contas falam direto com o servidor (decisão 8-A do M9): sem internet, a tela avisa. */
export const MENSAGEM_SEM_CONEXAO =
  'Sem conexão. As contas precisam de internet: confira sua conexão e tente de novo.'

/** Sem internet, o mês pedido passa do que está guardado no aparelho (#339). */
export const MENSAGEM_FORA_DA_COPIA =
  'Sem internet, e este mês não está guardado no aparelho. Conecte-se para ver.'

/** A mensagem de um erro ao falar com a API das contas, pronta para a tela. */
export function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ErroForaDaCopia) return MENSAGEM_FORA_DA_COPIA
  if (erro instanceof ErroDaApi) {
    return erro.status === 0 ? MENSAGEM_SEM_CONEXAO : erro.detalhe
  }
  return 'Algo deu errado. Tente de novo.'
}
