import { useCallback, useEffect, useState } from 'react'
import { listarVencimentos } from '../api/contas.ts'
import type { Periodo, Vencimento } from '../api/tipos.ts'
import { mensagemDoErro } from './conexao.ts'

export type EstadoDosVencimentos =
  | { situacao: 'carregando' }
  | { situacao: 'pronto'; vencimentos: Vencimento[] }
  | { situacao: 'erro'; mensagem: string }

/** Os vencimentos do período, com "tentar de novo" (#305) e "recarregar" depois de pagar (#307). */
export function useVencimentos({ de, ate }: Periodo) {
  const [estado, setEstado] = useState<EstadoDosVencimentos>({
    situacao: 'carregando',
  })
  const [busca, setBusca] = useState(0)

  useEffect(() => {
    let ativo = true
    listarVencimentos({ de, ate })
      .then((vencimentos) => {
        if (ativo) setEstado({ situacao: 'pronto', vencimentos })
      })
      .catch((erro: unknown) => {
        if (ativo)
          setEstado({ situacao: 'erro', mensagem: mensagemDoErro(erro) })
      })
    return () => {
      ativo = false
    }
  }, [de, ate, busca])

  const tentarDeNovo = useCallback(() => {
    setEstado({ situacao: 'carregando' })
    setBusca((n) => n + 1)
  }, [])

  /** Busca de novo sem voltar a "carregando": a lista fica na tela até chegar a nova (#307). */
  const recarregar = useCallback(() => setBusca((n) => n + 1), [])

  return { estado, tentarDeNovo, recarregar }
}
