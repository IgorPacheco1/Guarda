import { describe, expect, it } from 'vitest'
import { resumoMensal } from '../testes/dados.ts'
import {
  mediaPorMes,
  mesMaisCaro,
  periodoDaOpcao,
  periodoPorExtenso,
} from './periodos.ts'

describe('períodos da Visão geral (#399)', () => {
  it('todos vão até o fim do mês atual; "tudo" deixa o começo com a API', () => {
    expect(periodoDaOpcao('seis', '2027-02')).toEqual({
      de: '2026-09-01',
      ate: '2027-02-28',
    })
    expect(periodoDaOpcao('ano', '2027-02')).toEqual({
      de: '2027-01-01',
      ate: '2027-02-28',
    })
    expect(periodoDaOpcao('tudo', '2027-02')).toEqual({ ate: '2027-02-28' })
  })

  it('o nome do período no meio da frase', () => {
    const { meses } = resumoMensal([['2026-08', 1, 1]])
    expect(periodoPorExtenso('seis', meses)).toBe('nos últimos 6 meses')
    expect(periodoPorExtenso('ano', meses)).toBe('em 2026')
    expect(periodoPorExtenso('tudo', meses)).toBe('desde agosto de 2026')
  })
})

describe('média por mês (#399)', () => {
  it('conta do primeiro mês com lançamento até o último que acabou', () => {
    const { meses } = resumoMensal([
      ['2026-08', 0, 0], // antes de usar o app: não conta
      ['2026-09', 1000, 0], // já usava, e não gastou: conta
      ['2026-10', 0, 100.01],
      ['2026-11', 0, 200],
      ['2026-12', 0, 5000], // o mês atual: não conta
    ])
    expect(mediaPorMes(meses, '2026-12')).toBe(100)
  })

  it('sem nenhum mês acabado, ou sem lançamentos: sem média', () => {
    expect(
      mediaPorMes(resumoMensal([['2026-12', 0, 50]]).meses, '2026-12'),
    ).toBeNull()
    expect(
      mediaPorMes(resumoMensal([['2026-11', 0, 0]]).meses, '2026-12'),
    ).toBeNull()
  })
})

describe('mês mais caro (#399)', () => {
  it('o de maior gasto; no empate, o primeiro', () => {
    const { meses } = resumoMensal([
      ['2026-10', 0, 50],
      ['2026-11', 0, 80],
      ['2026-12', 0, 80],
    ])
    expect(mesMaisCaro(meses)?.mes).toBe('2026-11')
  })

  it('com gasto em um mês só, não há com o que comparar', () => {
    const { meses } = resumoMensal([
      ['2026-11', 900, 0],
      ['2026-12', 0, 80],
    ])
    expect(mesMaisCaro(meses)).toBeNull()
  })
})
