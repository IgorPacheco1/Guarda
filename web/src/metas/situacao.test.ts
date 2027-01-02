import { describe, expect, it } from 'vitest'
import { guardarPorMes, montarMeta, nomeDoPrazo } from './situacao.ts'

const HOJE = '2027-01'

const situacao = (guardado: number, prazo: string | null = null) =>
  montarMeta(
    {
      id: '1',
      nome: 'Viagem',
      valor: 3000,
      icone: 'plane',
      cor: 'azul',
      prazo,
      arquivada: false,
    },
    guardado,
    HOJE,
  )

// Os mesmos casos do SituacaoDaMetaTests, no backend: os dois lados dão o mesmo número.
describe('a situação da meta (#444)', () => {
  it('sem prazo, mostra só quanto falta', () => {
    expect(situacao(1200)).toMatchObject({
      falta: 1800,
      percentual: 40,
      alcancada: false,
      porMes: null,
    })
  })

  it.each([
    ['2027-07', 257.15], // 1800 / 7 = 257,142...: para cima, senão faltaria um centavo no fim
    ['2027-06', 300],
    ['2027-01', 1800],
    ['2028-01', 138.47],
  ])('até %s, guarda %d por mês, contando o atual', (prazo, porMes) => {
    expect(situacao(1200, prazo).porMes).toBe(porMes)
  })

  it('com o prazo vencido, não há quanto por mês', () => {
    expect(situacao(1200, '2026-12')).toMatchObject({
      falta: 1800,
      porMes: null,
    })
  })

  it('alcançada quando chega no valor ou passa dele', () => {
    for (const guardado of [3000, 3500]) {
      expect(situacao(guardado, '2027-07')).toMatchObject({
        alcancada: true,
        falta: 0,
        porMes: null,
      })
    }
    expect(situacao(3500).percentual).toBe(116.6)
  })

  it('a porcentagem não arredonda para cima', () => {
    expect(situacao(2999.99)).toMatchObject({
      percentual: 99.9,
      alcancada: false,
    })
  })

  it('não erra o centavo nas contas do JavaScript', () => {
    expect(guardarPorMes(0.3, '2027-03', HOJE)).toBe(0.1)
    expect(guardarPorMes(1.1, '2027-01', HOJE)).toBe(1.1)
  })

  it('diz o ano do prazo só se for outro', () => {
    expect(nomeDoPrazo('2027-07', HOJE)).toBe('julho')
    expect(nomeDoPrazo('2028-07', HOJE)).toBe('julho de 2028')
  })
})
