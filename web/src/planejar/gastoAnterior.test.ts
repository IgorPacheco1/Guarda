import { describe, expect, it } from 'vitest'
import { MERCADO, resumo, TRANSPORTE } from '../testes/dados.ts'
import { gastoNaCategoria } from './gastoAnterior.ts'

const doMes = (mes: string, mercado: number) =>
  resumo({
    de: `${mes}-01`,
    ate: `${mes}-28`,
    despesas:
      mercado === 0
        ? []
        : [
            {
              id: MERCADO.id,
              nome: MERCADO.nome,
              icone: MERCADO.icone,
              cor: MERCADO.cor,
              total: mercado,
              quantidade: 1,
              percentual: 100,
            },
          ],
  })

describe('gastoNaCategoria (#440)', () => {
  it('mostra cada mês e a média, em centavos exatos', () => {
    const resumos = [
      doMes('2026-10', 612.4),
      doMes('2026-11', 548.1),
      doMes('2026-12', 684.5),
    ]

    expect(gastoNaCategoria(resumos, MERCADO.id)).toEqual({
      meses: [
        { mes: '2026-10', total: 612.4 },
        { mes: '2026-11', total: 548.1 },
        { mes: '2026-12', total: 684.5 },
      ],
      media: 615,
    })
  })

  it('os meses de antes do primeiro lançamento não puxam a média para baixo', () => {
    const resumos = [
      doMes('2026-10', 0),
      doMes('2026-11', 100),
      doMes('2026-12', 0),
    ]

    expect(gastoNaCategoria(resumos, MERCADO.id)).toEqual({
      meses: [
        { mes: '2026-11', total: 100 },
        { mes: '2026-12', total: 0 },
      ],
      media: 50,
    })
  })

  it('sem gasto na categoria, não há o que mostrar', () => {
    const resumos = [doMes('2026-11', 100), doMes('2026-12', 50)]

    expect(gastoNaCategoria(resumos, TRANSPORTE.id)).toBeNull()
    expect(gastoNaCategoria([doMes('2026-12', 0)], MERCADO.id)).toBeNull()
  })
})
