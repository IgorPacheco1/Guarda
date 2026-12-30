import { describe, expect, it } from 'vitest'
import {
  diaDeMaiorGasto,
  diaNaPosicao,
  diaNoEixo,
  diaPelaTecla,
  mediaDiaria,
} from './gastoPorDia.ts'

describe('média diária do gasto (#189)', () => {
  it('mês passado: divide pelo mês inteiro', () => {
    expect(mediaDiaria(310, 31, '2026-10', '2026-11-05')).toBe(10)
  })

  it('mês atual: divide pelos dias até hoje', () => {
    expect(mediaDiaria(150, 30, '2026-11', '2026-11-05')).toBe(30)
  })

  it('arredonda para centavos', () => {
    expect(mediaDiaria(100, 30, '2026-11', '2026-11-03')).toBe(33.33)
  })

  it('mês futuro: sem média', () => {
    expect(mediaDiaria(80, 31, '2026-12', '2026-11-05')).toBeNull()
  })
})

describe('dia de maior gasto (#189)', () => {
  it('o maior; no empate, o primeiro', () => {
    expect(
      diaDeMaiorGasto([
        { data: '2026-11-01', total: 10 },
        { data: '2026-11-02', total: 50 },
        { data: '2026-11-03', total: 50 },
      ]),
    ).toEqual({ data: '2026-11-02', total: 50 })
  })

  it('sem gasto nenhum: null', () => {
    expect(diaDeMaiorGasto([{ data: '2026-11-01', total: 0 }])).toBeNull()
    expect(diaDeMaiorGasto([])).toBeNull()
  })
})

describe('escolher o dia no gráfico (#397)', () => {
  const grafico = { left: 20, width: 310 }

  it('vale a coluna inteira do dia', () => {
    expect(diaNaPosicao(20, grafico, 31)).toBe(0)
    expect(diaNaPosicao(29, grafico, 31)).toBe(0)
    expect(diaNaPosicao(31, grafico, 31)).toBe(1)
  })

  it('fora do gráfico, fica na ponta mais perto', () => {
    expect(diaNaPosicao(-50, grafico, 31)).toBe(0)
    expect(diaNaPosicao(900, grafico, 31)).toBe(30)
  })

  it('as teclas andam um dia, uma semana ou até a ponta, sem sair do mês', () => {
    expect(diaPelaTecla('ArrowRight', 3, 30)).toBe(4)
    expect(diaPelaTecla('ArrowLeft', 0, 30)).toBe(0)
    expect(diaPelaTecla('PageUp', 25, 30)).toBe(29)
    expect(diaPelaTecla('PageDown', 10, 30)).toBe(3)
    expect(diaPelaTecla('Home', 10, 30)).toBe(0)
    expect(diaPelaTecla('End', 10, 30)).toBe(29)
    expect(diaPelaTecla('Tab', 10, 30)).toBeNull()
  })

  it('o eixo mostra de cinco em cinco, sem grudar no último dia', () => {
    const eixo = (n: number) =>
      Array.from({ length: n }, (_, i) => i + 1).filter((d) => diaNoEixo(d, n))
    expect(eixo(31)).toEqual([1, 5, 10, 15, 20, 25, 31])
    expect(eixo(30)).toEqual([1, 5, 10, 15, 20, 25, 30])
    expect(eixo(28)).toEqual([1, 5, 10, 15, 20, 25, 28])
  })
})
