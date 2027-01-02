import { describe, expect, it } from 'vitest'
import { montarOrcamento } from './montarOrcamento.ts'

const linha = (nome: string, limite: number, gasto: number) => ({
  id: nome,
  nome,
  icone: 'shopping-cart',
  cor: 'verde',
  limite,
  gasto,
})

// Os mesmos casos do OrcamentoServiceTests, no backend: os dois lados dão o mesmo número.
describe('montarOrcamento (#440)', () => {
  it('soma os limites e põe a mais comprometida primeiro', () => {
    const orcamento = montarOrcamento('2027-01', [
      linha('Transporte', 400, 0),
      linha('Mercado', 600, 498),
      linha('Lazer', 150, 180),
    ])

    expect(orcamento).toMatchObject({
      mes: '2027-01',
      limite: 1150,
      gasto: 678,
      resta: 472,
      percentual: 58.9,
    })
    expect(
      orcamento.categorias.map(({ nome, resta, situacao }) => [
        nome,
        resta,
        situacao,
      ]),
    ).toEqual([
      ['Lazer', -30, 'PASSOU'],
      ['Mercado', 102, 'PERTO_DO_LIMITE'],
      ['Transporte', 400, 'DENTRO'],
    ])
  })

  it.each([
    [0, 'DENTRO', 0],
    [79.99, 'DENTRO', 79.9],
    [80, 'PERTO_DO_LIMITE', 80],
    [99.99, 'PERTO_DO_LIMITE', 99.9],
    [100, 'PERTO_DO_LIMITE', 100],
    [100.01, 'PASSOU', 100],
    [250, 'PASSOU', 250],
  ])('gasto de %d num limite de 100: %s', (gasto, situacao, percentual) => {
    const [categoria] = montarOrcamento('2027-01', [
      linha('Mercado', 100, gasto),
    ]).categorias

    expect(categoria).toMatchObject({ situacao, percentual })
  })

  it('sem nenhum limite, tudo zero', () => {
    expect(montarOrcamento('2027-01', [])).toEqual({
      mes: '2027-01',
      limite: 0,
      gasto: 0,
      resta: 0,
      percentual: 0,
      categorias: [],
    })
  })
})
