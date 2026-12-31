import { describe, expect, it } from 'vitest'
import { cartao } from '../testes/dados.ts'
import { textoDaFatura, totalQueVence } from './faturas.ts'

const { faturaAPagar, faturaAberta } = cartao()
const FECHADA = faturaAPagar!
const LOJA = cartao({
  id: 'loja',
  limite: null,
  limiteUsado: 128.4,
  faturaAPagar: null,
  faturaAberta: {
    mes: '2027-01',
    fechamento: '2027-01-10',
    vencimento: '2027-01-17',
    total: 128.4,
    situacao: 'ABERTA',
  },
})

describe('texto da fatura', () => {
  it('diz a situação e as datas', () => {
    expect(textoDaFatura(FECHADA, '2026-12-29')).toBe('Fechada, vence 05/01')
    expect(textoDaFatura(FECHADA, '2027-01-05')).toBe('Fechada, vence hoje')
    expect(
      textoDaFatura({ ...FECHADA, situacao: 'ATRASADA' }, '2027-01-06'),
    ).toBe('Atrasada, venceu 05/01')
    expect(textoDaFatura(LOJA.faturaAberta, '2026-12-29')).toBe(
      'Aberta, fecha 10/01 e vence 17/01',
    )
    expect(
      textoDaFatura({ ...faturaAberta, situacao: 'PAGA' }, '2026-12-29'),
    ).toBe('Paga, vence 05/02')
  })
})

describe('total que vence no mês', () => {
  it('soma a fatura a pagar de um cartão com a aberta do outro', () => {
    expect(totalQueVence([cartao(), LOJA], '2026-12')).toEqual({
      mes: '2027-01',
      total: 698.6,
    })
  })

  it('sem nada para pagar, não há total', () => {
    const zerada = { ...LOJA.faturaAberta, total: 0 }
    const paga = { ...LOJA.faturaAberta, situacao: 'PAGA' as const }
    expect(totalQueVence([], '2026-12')).toBeNull()
    expect(
      totalQueVence(
        [
          cartao({ limiteUsado: 0, faturaAPagar: null, faturaAberta: zerada }),
          cartao({ limiteUsado: 0, faturaAPagar: null, faturaAberta: paga }),
        ],
        '2026-12',
      ),
    ).toBeNull()
  })

  it('uma atrasada de outro mês não entra no total deste', () => {
    const atrasado = cartao({
      limiteUsado: 341.7,
      faturaAPagar: {
        ...FECHADA,
        mes: '2026-11',
        total: 100,
        situacao: 'ATRASADA',
      },
    })
    expect(totalQueVence([atrasado], '2026-12')).toEqual({
      mes: '2027-02',
      total: 241.7,
    })
  })

  it('não mostra um total errado quando um cartão tem outra fatura no mês', () => {
    // Deve 500 a mais do que as duas faturas que a lista traz: a de janeiro não aparece nelas.
    const comOutra = cartao({
      limiteUsado: 841.7,
      faturaAPagar: {
        ...FECHADA,
        mes: '2026-12',
        total: 100,
        situacao: 'ATRASADA',
      },
    })
    expect(totalQueVence([comOutra, LOJA], '2027-01')).toBeNull()
  })
})
