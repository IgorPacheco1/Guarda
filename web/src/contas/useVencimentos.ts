import { useCallback, useEffect, useState } from 'react'
import { listarVencimentos } from '../api/contas.ts'
import type { Periodo, Vencimento } from '../api/tipos.ts'
import { mensagemDoErro } from './conexao.ts'

export type EstadoDosVencimentos =
  | { situacao: 'carregando' }
  | { situacao: 'pronto'; vencimentos: Vencimento[] }
  | { situacao: 'erro'; mensagem: string }

/** Os vencimentos do período, com "tentar de novo" (#305). */
export function useVencimentos({ de, ate }: Periodo) {
  const [estado, setEstado] = useState<EstadoDosVencimentos>({
    situacao: 'carregando',
  })
  const [tentativa, setTentativa] = useState(0)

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
  }, [de, ate, tentativa])

  const tentarDeNovo = useCallback(() => {
    setEstado({ situacao: 'carregando' })
    setTentativa((n) => n + 1)
  }, [])

  return { estado, tentarDeNovo }
}
