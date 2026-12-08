import { describe, expect, it } from 'vitest'
import { CATEGORIA_DO_SALARIO, vencimento } from '../testes/dados.ts'
import {
  casasDoMes,
  diaPelaTecla,
  marcasDoDia,
  rotuloDoDia,
  tituloDoDia,
  vencimentosPorDia,
} from './calendario.ts'

describe('grade do calendário das Contas (#309)', () => {
  it('começa no domingo: casas vazias antes do dia 1', () => {
    const dezembro = casasDoMes('2026-12') // 01/12/2026 é uma terça
    expect(dezembro.slice(0, 3)).toEqual([null, null, '2026-12-01'])
    expect(dezembro).toHaveLength(2 + 31)
    const fevereiro = casasDoMes('2026-02') // 01/02/2026 é um domingo
    expect(fevereiro[0]).toBe('2026-02-01')
    expect(fevereiro).toHaveLength(28)
  })

  it('separa os vencimentos por dia, só os do mês', () => {
    const doDia5 = vencimento({ vencimento: '2026-12-05' })
    const deNovembro = vencimento({
      vencimento: '2026-11-20',
      situacao: 'ATRASADA',
    })
    const porDia = vencimentosPorDia([doDia5, deNovembro], '2026-12')
    expect([...porDia.keys()]).toEqual(['2026-12-05'])
  })

  it('conta as marcas e diz ao leitor de tela quantas contas o dia tem', () => {
    const marcas = marcasDoDia([
      vencimento({ situacao: 'ATRASADA' }),
      vencimento(),
      vencimento(),
      vencimento({ categoria: CATEGORIA_DO_SALARIO }),
      vencimento({ situacao: 'PAGA' }),
      vencimento({ situacao: 'PAGA', categoria: CATEGORIA_DO_SALARIO }),
    ])
    expect(marcas).toEqual({
      atrasadas: 1,
      aPagar: 2,
      aReceber: 1,
      pagas: 1,
      recebidas: 1,
    })
    expect(rotuloDoDia('2026-12-10', marcas)).toBe(
      '10 de dezembro, 1 conta atrasada, 2 contas a pagar, 1 conta a receber, 1 conta paga, 1 conta recebida',
    )
    expect(rotuloDoDia('2026-12-01', marcasDoDia())).toBe('1 de dezembro')
  })

  it('o título do dia escolhido', () => {
    expect(tituloDoDia('2026-12-07', '2026-12-07')).toBe(
      'Hoje, segunda, 7 de dezembro',
    )
    expect(tituloDoDia('2026-12-10', '2026-12-07')).toBe(
      'Quinta, 10 de dezembro',
    )
  })

  it('as setas andam pelos dias, sem sair do mês; Home e End vão ao começo e ao fim da semana', () => {
    const casas = casasDoMes('2026-12')
    expect(diaPelaTecla('2026-12-07', 'ArrowRight', casas)).toBe('2026-12-08')
    expect(diaPelaTecla('2026-12-07', 'ArrowLeft', casas)).toBe('2026-12-06')
    expect(diaPelaTecla('2026-12-07', 'ArrowDown', casas)).toBe('2026-12-14')
    expect(diaPelaTecla('2026-12-07', 'ArrowUp', casas)).toBeNull()
    expect(diaPelaTecla('2026-12-01', 'ArrowLeft', casas)).toBeNull()
    expect(diaPelaTecla('2026-12-31', 'ArrowDown', casas)).toBeNull()
    expect(diaPelaTecla('2026-12-10', 'Home', casas)).toBe('2026-12-06')
    expect(diaPelaTecla('2026-12-10', 'End', casas)).toBe('2026-12-12')
    expect(diaPelaTecla('2026-12-03', 'Home', casas)).toBe('2026-12-01')
    expect(diaPelaTecla('2026-12-29', 'End', casas)).toBe('2026-12-31')
    expect(diaPelaTecla('2026-12-07', 'Enter', casas)).toBeNull()
  })
})
