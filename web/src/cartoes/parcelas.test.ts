import { describe, expect, it } from 'vitest'
import { faturasPossiveis } from './faturasPossiveis.ts'
import {
  dividirEmParcelas,
  erroDasParcelas,
  explicarCompra,
  textoDasParcelas,
  textoDoCartao,
} from './parcelas.ts'

const CICLO = { diaFechamento: 28, diaVencimento: 5 }
/** O R$ do Intl vem com espaço não separável. */
const comEspaco = (texto: string) => texto.replace(/\s/g, ' ')

describe('parcelas da compra (#407)', () => {
  it('divide como a API: os centavos que sobram vão na primeira', () => {
    expect(dividirEmParcelas(10000, 3)).toEqual({
      primeira: 3334,
      outras: 3333,
    })
    expect(dividirEmParcelas(39990, 4)).toEqual({
      primeira: 9999,
      outras: 9997,
    })
    expect(dividirEmParcelas(5290, 1)).toEqual({ primeira: 5290, outras: 5290 })
  })

  it('diz o valor de cada parcela', () => {
    expect(textoDasParcelas(10000, 1)).toBe('À vista')
    expect(comEspaco(textoDasParcelas(10000, 3))).toBe('3x de R$ 33,33')
    expect(textoDasParcelas(0, 3)).toBe('3x')
  })

  it('explica a fatura, os meses e os centavos', () => {
    expect(explicarCompra(CICLO, '2026-12-29', 10000, 1)).toBe(
      'Entra na fatura que vence em 05/02 e conta como gasto de dezembro.',
    )
    expect(comEspaco(explicarCompra(CICLO, '2026-12-29', 10000, 3))).toBe(
      'A primeira entra na fatura que vence em 05/02. Cada mês conta só a parcela dele, a partir de dezembro. A primeira é de R$ 33,34 por causa dos centavos.',
    )
    expect(explicarCompra(CICLO, '2026-12-29', 9000, 3)).not.toContain(
      'centavos',
    )
  })

  it('não deixa parcela de zero centavo', () => {
    expect(erroDasParcelas(2, 3)).toContain('pequeno demais')
    expect(erroDasParcelas(3, 3)).toBeUndefined()
    expect(erroDasParcelas(0, 3)).toBeUndefined() // ainda sem valor: o erro é outro
  })

  it('a marca só mostra a parcela quando há mais de uma', () => {
    const base = { apelido: 'Roxinho', parcela: 2 }
    expect(textoDoCartao({ ...base, totalDeParcelas: 10 })).toBe(
      'Roxinho · 2 de 10',
    )
    expect(textoDoCartao({ ...base, parcela: 1, totalDeParcelas: 1 })).toBe(
      'Roxinho',
    )
  })

  it('as faturas possíveis são a calculada, a anterior e a próxima, mais a gravada', () => {
    expect(faturasPossiveis(CICLO, '2026-12-29', null)).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
    ])
    expect(faturasPossiveis(CICLO, '2026-12-29', '2027-02')).toHaveLength(3)
    expect(faturasPossiveis(CICLO, '2026-12-29', '2026-11')[0]).toBe('2026-11')
  })
})
