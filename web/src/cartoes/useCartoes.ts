import { useEffect, useState } from 'react'
import type { Cartao } from '../api/tipos.ts'
import { listarCartoesOuCopia } from '../offline/comCopia.ts'

/**
 * Os cartões da pessoa, para as telas que só os usam se existirem (Lançar, Busca, editar). Vazio enquanto
 * carrega, se ela não tem nenhum ou se a consulta falhar: nesses casos a tela fica como sempre foi. Sem
 * internet, vêm da cópia do aparelho (#411).
 */
export function useCartoes(): Cartao[] {
  const [cartoes, setCartoes] = useState<Cartao[]>([])
  useEffect(() => {
    let ativo = true
    listarCartoesOuCopia()
      .then((lista) => {
        if (ativo) setCartoes(lista)
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [])
  return cartoes
}
