import { describe, expect, it } from 'vitest'
import { mesDaOpcao, opcaoDoPrazo, prazoEscolhido } from './prazo.ts'

const HOJE = '2027-01'
const VAZIO = { mes: '', ano: '' }

describe('o prazo da meta (#444)', () => {
  it('conta o mês atual: em "6 meses", dá para guardar 6 vezes', () => {
    expect(mesDaOpcao('seis', HOJE)).toBe('2027-06')
    expect(mesDaOpcao('um', HOJE)).toBe('2027-12')
    expect(mesDaOpcao('dois', HOJE)).toBe('2028-12')
  })

  it('mostra a escolha do prazo já salvo', () => {
    expect(opcaoDoPrazo(null, HOJE)).toBe('sem')
    expect(opcaoDoPrazo('2027-06', HOJE)).toBe('seis')
    expect(opcaoDoPrazo('2027-07', HOJE)).toBe('outro')
  })

  it('diz quando falta escolher o mês ou o ano', () => {
    expect(prazoEscolhido('sem', VAZIO, HOJE)).toBeNull()
    expect(prazoEscolhido('um', VAZIO, HOJE)).toBe('2027-12')
    expect(
      prazoEscolhido('outro', { mes: '07', ano: '' }, HOJE),
    ).toBeUndefined()
    expect(
      prazoEscolhido('outro', { mes: '', ano: '2028' }, HOJE),
    ).toBeUndefined()
    expect(prazoEscolhido('outro', { mes: '07', ano: '2028' }, HOJE)).toBe(
      '2028-07',
    )
  })
})
