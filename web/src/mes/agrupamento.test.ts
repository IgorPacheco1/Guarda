import { describe, expect, it } from 'vitest'
import type { Transacao } from '../api/tipos.ts'
import { agruparPorDia } from './agrupamento.ts'

function transacao(id: string, data: string): Transacao {
  return {
    id,
    valor: 10,
    data,
    descricao: null,
    categoria: {
      id: 'c1',
      nome: 'Mercado',
      tipo: 'DESPESA',
      icone: 'shopping-cart',
      cor: 'verde',
    },
  }
}

describe('agruparPorDia', () => {
  it('junta as transações do mesmo dia, na ordem da API', () => {
    const dias = agruparPorDia([
      transacao('a', '2026-11-04'),
      transacao('b', '2026-11-04'),
      transacao('c', '2026-11-01'),
    ])

    expect(dias.map((d) => d.data)).toEqual(['2026-11-04', '2026-11-01'])
    expect(dias[0].transacoes.map((t) => t.id)).toEqual(['a', 'b'])
    expect(dias[1].transacoes.map((t) => t.id)).toEqual(['c'])
  })

  it('lista vazia não tem dias', () => {
    expect(agruparPorDia([])).toEqual([])
  })

  it('os aguardando envio entram no dia deles, e um dia só de pendentes fica na ordem (#337)', () => {
    const pendente = (id: string, data: string) => ({
      id,
      data,
      valor: 5,
      descricao: null,
      categoria: undefined,
    })

    const dias = agruparPorDia(
      [transacao('a', '2026-11-04'), transacao('c', '2026-11-01')],
      [pendente('p1', '2026-11-04'), pendente('p2', '2026-11-03')],
    )

    expect(dias.map((d) => d.data)).toEqual([
      '2026-11-04',
      '2026-11-03',
      '2026-11-01',
    ])
    expect(dias[0].pendentes.map((p) => p.id)).toEqual(['p1'])
    expect(dias[1].transacoes).toEqual([])
    expect(dias[1].pendentes.map((p) => p.id)).toEqual(['p2'])
  })
})
