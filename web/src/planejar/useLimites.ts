import { useCallback, useEffect, useState } from 'react'
import { buscarOrcamento } from '../api/orcamento.ts'
import type { CategoriaNoOrcamento } from '../api/tipos.ts'
import type { Mes } from '../formatacao/datas.ts'

const NENHUM: CategoriaNoOrcamento[] = []

/**
 * As categorias com limite no mês, para os avisos fora de Planejar (#441). São um extra: enquanto carrega,
 * sem limites ou se a consulta falhar, a lista vem vazia, e a tela fica como sempre foi. Com `null`, nem
 * pergunta. Ao recarregar, a lista de antes continua até a nova chegar.
 */
export function useLimites(mes: Mes | null) {
  const [recebido, setRecebido] = useState<{
    mes: Mes
    categorias: CategoriaNoOrcamento[]
  } | null>(null)
  const [busca, setBusca] = useState(0)
  const recarregar = useCallback(() => setBusca((n) => n + 1), [])

  useEffect(() => {
    if (mes === null) return
    let ativo = true
    buscarOrcamento(mes)
      .then(({ categorias }) => {
        if (ativo) setRecebido({ mes, categorias })
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [mes, busca])

  const limites =
    recebido !== null && recebido.mes === mes ? recebido.categorias : NENHUM
  return { limites, recarregar }
}
