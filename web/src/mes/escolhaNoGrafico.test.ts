import { describe, expect, it } from 'vitest'
import { posicaoNoGrafico, posicaoPelaTecla } from './escolhaNoGrafico.ts'

describe('escolher uma barra no gráfico (#397)', () => {
  const grafico = { left: 20, width: 310 }

  it('vale a coluna inteira da barra', () => {
    expect(posicaoNoGrafico(20, grafico, 31)).toBe(0)
    expect(posicaoNoGrafico(29, grafico, 31)).toBe(0)
    expect(posicaoNoGrafico(31, grafico, 31)).toBe(1)
  })

  it('fora do gráfico, fica na ponta mais perto', () => {
    expect(posicaoNoGrafico(-50, grafico, 31)).toBe(0)
    expect(posicaoNoGrafico(900, grafico, 31)).toBe(30)
  })

  it('as teclas andam uma barra, um salto ou até a ponta, sem sair do gráfico', () => {
    expect(posicaoPelaTecla('ArrowRight', 3, 30, 7)).toBe(4)
    expect(posicaoPelaTecla('ArrowLeft', 0, 30, 7)).toBe(0)
    expect(posicaoPelaTecla('PageUp', 25, 30, 7)).toBe(29)
    expect(posicaoPelaTecla('PageDown', 10, 30, 7)).toBe(3)
    expect(posicaoPelaTecla('Home', 10, 30, 7)).toBe(0)
    expect(posicaoPelaTecla('End', 10, 30, 7)).toBe(29)
    expect(posicaoPelaTecla('Tab', 10, 30, 7)).toBeNull()
  })
})
