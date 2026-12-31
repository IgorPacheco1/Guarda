import { describe, expect, it } from 'vitest'
import {
  faturaDaCompra,
  fechamentoDaFatura,
  resumoDaFatura,
  vencimentoDaFatura,
} from './ciclo.ts'

const ciclo = (diaFechamento: number, diaVencimento: number) => ({
  diaFechamento,
  diaVencimento,
})

/** Os mesmos casos do CicloDaFaturaTests e do FaturaServiceTests, da API. */
describe('datas da fatura', () => {
  it('fecha no mês anterior ou no mesmo mês do vencimento', () => {
    expect(fechamentoDaFatura(ciclo(28, 5), '2027-01')).toBe('2026-12-28')
    expect(vencimentoDaFatura(ciclo(28, 5), '2027-01')).toBe('2027-01-05')
    expect(fechamentoDaFatura(ciclo(10, 17), '2027-01')).toBe('2027-01-10')
    expect(fechamentoDaFatura(ciclo(10, 10), '2027-02')).toBe('2027-01-10')
  })

  it('o dia 31 cai no último dia dos meses curtos', () => {
    expect(fechamentoDaFatura(ciclo(31, 8), '2027-03')).toBe('2027-02-28')
    expect(fechamentoDaFatura(ciclo(31, 8), '2028-03')).toBe('2028-02-29')
    expect(vencimentoDaFatura(ciclo(20, 31), '2027-04')).toBe('2027-04-30')
    expect(vencimentoDaFatura(ciclo(20, 31), '2027-05')).toBe('2027-05-31')
  })

  it('a compra no dia do fechamento vai para a próxima fatura', () => {
    expect(faturaDaCompra(ciclo(28, 5), '2026-12-27')).toBe('2027-01')
    expect(faturaDaCompra(ciclo(28, 5), '2026-12-28')).toBe('2027-02')
    expect(faturaDaCompra(ciclo(10, 17), '2026-12-09')).toBe('2026-12')
    expect(faturaDaCompra(ciclo(10, 17), '2026-12-10')).toBe('2027-01')
  })

  it.each([
    ['2027-03', '2027-01-03', 10, false, 'FUTURA'],
    ['2027-02', '2027-01-03', 10, false, 'ABERTA'],
    ['2027-01', '2027-01-05', 10, false, 'FECHADA'], // vence hoje
    ['2027-01', '2027-01-06', 10, false, 'ATRASADA'],
    ['2027-01', '2027-01-06', 0, false, 'FECHADA'],
    ['2027-01', '2027-01-06', 10, true, 'PAGA'],
  ])('%s em %s, com %d (paga: %s): %s', (mes, hoje, total, paga, situacao) => {
    expect(resumoDaFatura(ciclo(28, 5), mes, hoje, total, paga).situacao).toBe(
      situacao,
    )
  })
})
