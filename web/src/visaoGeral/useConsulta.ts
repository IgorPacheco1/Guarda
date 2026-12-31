import { useCallback, useEffect, useState } from 'react'
import { ErroDaApi } from '../api/cliente.ts'

export type Consulta<T> =
  | { situacao: 'carregando' }
  | { situacao: 'erro'; mensagem: string }
  | { situacao: 'pronto'; resposta: T }

/**
 * Faz uma consulta à API e refaz quando ela muda (outro período) ou no "Tentar de novo". Resposta
 * atrasada de uma consulta anterior é ignorada.
 *
 * `consulta` precisa vir de um `useMemo`: é a mudança dela que dispara o pedido novo. Com `null`,
 * espera (falta alguma coisa para poder perguntar).
 */
export function useConsulta<T>(
  consulta: (() => Promise<T>) | null,
  mensagemDeErro: string,
) {
  const [tentativa, setTentativa] = useState(0)
  const [recebido, setRecebido] = useState<{
    consulta: () => Promise<T>
    tentativa: number
    dados: Consulta<T>
  } | null>(null)

  useEffect(() => {
    if (!consulta) return
    let ativo = true
    const receber = (dados: Consulta<T>) => {
      if (ativo) setRecebido({ consulta, tentativa, dados })
    }
    consulta()
      .then((resposta) => receber({ situacao: 'pronto', resposta }))
      .catch((erro: unknown) =>
        receber({
          situacao: 'erro',
          mensagem: erro instanceof ErroDaApi ? erro.detalhe : mensagemDeErro,
        }),
      )
    return () => {
      ativo = false
    }
  }, [consulta, tentativa, mensagemDeErro])

  const tentarDeNovo = useCallback(() => setTentativa((n) => n + 1), [])
  const dados: Consulta<T> =
    recebido?.consulta === consulta && recebido.tentativa === tentativa
      ? recebido.dados
      : { situacao: 'carregando' }

  return { dados, tentarDeNovo }
}
