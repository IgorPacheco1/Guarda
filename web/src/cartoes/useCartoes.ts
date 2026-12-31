import { useEffect, useState } from 'react'
import { listarCartoes } from '../api/cartoes.ts'
import type { Cartao } from '../api/tipos.ts'

/**
 * Os cartões da pessoa, para as telas que só os usam se existirem (Lançar, Busca, editar). Vazio enquanto
 * carrega, se ela não tem nenhum ou se a consulta falhar: nesses casos a tela fica como sempre foi.
 */
export function useCartoes(): Cartao[] {
  const [cartoes, setCartoes] = useState<Cartao[]>([])
  useEffect(() => {
    let ativo = true
    listarCartoes()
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
