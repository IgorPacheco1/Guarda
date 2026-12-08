import { describe, expect, it } from 'vitest'
import { lerBoleto, vencimentoDoFator } from './boleto.ts'

/**
 * Códigos inventados para os testes (#306), com os dígitos verificadores calculados pelas regras
 * da FEBRABAN. Nenhum é de um boleto de verdade.
 */
const HOJE = '2026-12-07'

/** Itaú (341), vencimento 10/12/2026 (fator 1656, na contagem nova), R$ 159,90. */
const BANCARIO = '34191234546789012345767890123457416560000015990'
const BANCARIO_COM_PONTOS =
  '34191.23454 67890.123457 67890.123457 4 16560000015990'
const BANCARIO_BARRAS = '34194165600000159901234567890123456789012345'
/** Banco do Brasil (001), vencimento 10/05/2024 (fator 9712, contagem antiga), R$ 1.234,56. */
const BANCARIO_ANTIGO = '00199876504321098765743210987657197120000123456'
/** Bradesco (237), sem vencimento (fator 0000) e sem valor. */
const BANCARIO_SEM_NADA = '23791111112222233333244444555559100000000000000'
/** Convênio de energia, valor em reais, dígitos em módulo 10: R$ 189,90. */
const CONVENIO_MODULO_10 = '836100000014899000012026612101234567789012345672'
const CONVENIO_BARRAS = '83610000001899000012026121012345678901234567'
/** Convênio, valor em reais, dígitos em módulo 11: R$ 75,50. */
const CONVENIO_MODULO_11 = '858500000002755012345670890123456785901234567894'
/** Convênio com valor de "referência" (identificador 7): não serve como valor. */
const CONVENIO_REFERENCIA = '827300000003123412345670890123456786901234567898'

/** Troca o número na posição (contada de 0) por outro. */
function trocar(codigo: string, posicao: number): string {
  const novo = (Number(codigo[posicao]) + 1) % 10
  return codigo.slice(0, posicao) + novo + codigo.slice(posicao + 1)
}

describe('código do boleto (#306)', () => {
  it('lê o valor e o vencimento da linha digitável do boleto bancário', () => {
    const esperado = {
      situacao: 'ok',
      boleto: { tipo: 'BANCARIO', centavos: '15990', vencimento: '2026-12-10' },
    }
    expect(lerBoleto(BANCARIO, HOJE)).toEqual(esperado)
    expect(lerBoleto(BANCARIO_COM_PONTOS, HOJE)).toEqual(esperado)
    expect(lerBoleto(` ${BANCARIO}-\n`, HOJE)).toEqual(esperado)
    expect(lerBoleto(BANCARIO_BARRAS, HOJE)).toEqual(esperado)
  })

  it('usa a contagem do fator mais perto de hoje', () => {
    expect(lerBoleto(BANCARIO_ANTIGO, '2024-05-01')).toEqual({
      situacao: 'ok',
      boleto: {
        tipo: 'BANCARIO',
        centavos: '123456',
        vencimento: '2024-05-10',
      },
    })
  })

  it('o fator voltou a 1000 em 22/02/2025', () => {
    expect(vencimentoDoFator(9999, '2025-02-01')).toBe('2025-02-21')
    expect(vencimentoDoFator(1000, '2025-03-01')).toBe('2025-02-22')
    expect(vencimentoDoFator(1000, '2001-01-01')).toBe('2000-07-03')
    expect(vencimentoDoFator(1656, HOJE)).toBe('2026-12-10')
    // Perto da virada, um boleto antigo ainda é lido na contagem antiga.
    expect(vencimentoDoFator(9990, '2025-03-01')).toBe('2025-02-12')
    expect(vencimentoDoFator(0, HOJE)).toBeNull()
  })

  it('boleto sem vencimento e sem valor', () => {
    expect(lerBoleto(BANCARIO_SEM_NADA, HOJE)).toEqual({
      situacao: 'ok',
      boleto: { tipo: 'BANCARIO', centavos: null, vencimento: null },
    })
  })

  it('conta de consumo: lê o valor (módulo 10 e 11); o vencimento não vem no código', () => {
    expect(lerBoleto(CONVENIO_MODULO_10, HOJE)).toEqual({
      situacao: 'ok',
      boleto: { tipo: 'CONVENIO', centavos: '18990', vencimento: null },
    })
    expect(lerBoleto(CONVENIO_BARRAS, HOJE)).toEqual(
      lerBoleto(CONVENIO_MODULO_10, HOJE),
    )
    expect(lerBoleto(CONVENIO_MODULO_11, HOJE)).toMatchObject({
      boleto: { centavos: '7550' },
    })
    expect(lerBoleto(CONVENIO_REFERENCIA, HOJE)).toMatchObject({
      boleto: { centavos: null },
    })
  })

  it('aponta o bloco com o número errado', () => {
    expect(lerBoleto(trocar(BANCARIO, 2), HOJE)).toEqual({
      situacao: 'invalido',
      motivo:
        'O 1º bloco do código tem um número errado. Confira e cole ou digite de novo.',
    })
    expect(lerBoleto(trocar(BANCARIO, 25), HOJE)).toMatchObject({
      motivo: expect.stringContaining('3º bloco'),
    })
    expect(lerBoleto(trocar(CONVENIO_MODULO_11, 15), HOJE)).toMatchObject({
      motivo: expect.stringContaining('2º bloco'),
    })
  })

  it('um número trocado no valor não passa: o dígito geral não confere', () => {
    const motivo =
      'Os números do código não conferem. Confira se nenhum número foi trocado.'
    expect(lerBoleto(trocar(BANCARIO, 45), HOJE)).toEqual({
      situacao: 'invalido',
      motivo,
    })
    expect(lerBoleto(trocar(BANCARIO_BARRAS, 15), HOJE)).toEqual({
      situacao: 'invalido',
      motivo,
    })
  })

  it('explica o tamanho errado e o que não é número', () => {
    expect(lerBoleto('3419123454', HOJE)).toEqual({
      situacao: 'invalido',
      motivo:
        'O código tem 10 números. O de um boleto tem 47, e o de contas de luz, água e tributos, 48.',
    })
    expect(lerBoleto('3', HOJE)).toMatchObject({
      motivo: expect.stringContaining('tem 1 número.'),
    })
    expect(lerBoleto('3419A', HOJE)).toEqual({
      situacao: 'invalido',
      motivo: 'O código do boleto só tem números (pode ter pontos e espaços).',
    })
    expect(lerBoleto(`1${CONVENIO_MODULO_10.slice(1)}`, HOJE)).toMatchObject({
      motivo: expect.stringContaining('não é de conta de consumo'),
    })
  })
})
