import { useEffect, useState } from 'react'
import {
  aoMudarACopia,
  lerCartoes,
  lerContas,
  lerInfo,
  lerTodasAsTransacoes,
  type InfoDaCopia,
} from './copia.ts'

export type CopiaNoAparelho =
  | { situacao: 'carregando' }
  | { situacao: 'vazia' }
  | {
      situacao: 'guardada'
      info: InfoDaCopia
      lancamentos: number
      contas: number
      cartoes: number
    }

async function ler(): Promise<CopiaNoAparelho> {
  const info = await lerInfo()
  if (!info) return { situacao: 'vazia' }
  const [transacoes, contas, cartoes] = await Promise.all([
    lerTodasAsTransacoes(),
    lerContas(),
    lerCartoes(),
  ])
  if (!transacoes || !contas) return { situacao: 'vazia' }
  return {
    situacao: 'guardada',
    info,
    lancamentos: transacoes.length,
    contas: contas.contas.length,
    // Uma cópia de antes da #411 não tem os cartões.
    cartoes: cartoes?.cartoes.length ?? 0,
  }
}

/**
 * O que está guardado neste aparelho, para a tela Dados neste aparelho (#340): o período, quando
 * foi atualizado e quantos lançamentos, contas e cartões. Lê de novo quando a cópia muda ou é apagada.
 * As quantidades saem decifrando a cópia: não ficam gravadas em texto puro.
 */
export function useCopiaNoAparelho(): CopiaNoAparelho {
  const [copia, setCopia] = useState<CopiaNoAparelho>({
    situacao: 'carregando',
  })
  useEffect(() => {
    let ativo = true
    const reler = () => {
      ler()
        .catch((): CopiaNoAparelho => ({ situacao: 'vazia' }))
        .then((lida) => {
          if (ativo) setCopia(lida)
        })
    }
    reler()
    const parar = aoMudarACopia(reler)
    return () => {
      ativo = false
      parar()
    }
  }, [])
  return copia
}
