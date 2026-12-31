import { useCallback, useEffect, useState } from 'react'
import { listarVencimentos } from '../api/contas.ts'
import type { Periodo, Vencimento } from '../api/tipos.ts'
import { listarVencimentosOuCopia } from '../offline/comCopia.ts'
import { mensagemDoErro } from './conexao.ts'
import { listarFaturasComoVencimentos } from './faturasNasContas.ts'

export type EstadoDosVencimentos =
  | { situacao: 'carregando' }
  | {
      situacao: 'pronto'
      vencimentos: Vencimento[]
      /** Vieram da cópia do aparelho, sem internet: não dá para pagar daqui (#336). */
      daCopia: boolean
    }
  | { situacao: 'erro'; mensagem: string }

/**
 * Os vencimentos do período, com "tentar de novo" (#305) e "recarregar" depois de pagar (#307).
 * Com `usarCopia`, sem internet eles vêm da cópia do aparelho (#336, ADR-0041); sem a opção, a
 * falta de internet continua sendo um erro (as telas que ainda pedem conexão).
 *
 * Com `comFaturas`, as faturas dos cartões entram junto (#409). Da cópia do aparelho, vêm só as contas.
 */
export function useVencimentos(
  { de, ate }: Periodo,
  {
    usarCopia = false,
    comFaturas = false,
  }: { usarCopia?: boolean; comFaturas?: boolean } = {},
) {
  const [estado, setEstado] = useState<EstadoDosVencimentos>({
    situacao: 'carregando',
  })
  const [busca, setBusca] = useState(0)

  useEffect(() => {
    let ativo = true
    async function buscar() {
      const contas = usarCopia
        ? await listarVencimentosOuCopia({ de, ate })
        : {
            vencimentos: await listarVencimentos({ de, ate }),
            daCopia: false,
          }
      if (!comFaturas || contas.daCopia) return contas
      const faturas = await listarFaturasComoVencimentos({ de, ate })
      return { ...contas, vencimentos: [...contas.vencimentos, ...faturas] }
    }
    buscar()
      .then(({ vencimentos, daCopia }) => {
        if (ativo) setEstado({ situacao: 'pronto', vencimentos, daCopia })
      })
      .catch((erro: unknown) => {
        if (ativo)
          setEstado({ situacao: 'erro', mensagem: mensagemDoErro(erro) })
      })
    return () => {
      ativo = false
    }
  }, [de, ate, busca, usarCopia, comFaturas])

  const tentarDeNovo = useCallback(() => {
    setEstado({ situacao: 'carregando' })
    setBusca((n) => n + 1)
  }, [])

  /** Busca de novo sem voltar a "carregando": a lista fica na tela até chegar a nova (#307). */
  const recarregar = useCallback(() => setBusca((n) => n + 1), [])

  return { estado, tentarDeNovo, recarregar }
}
