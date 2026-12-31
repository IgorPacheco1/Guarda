import { describe, expect, it } from 'vitest'
import { validarConta, type DadosDaConta } from './validacao.ts'

const HOJE = '2026-12-07'

function dados(mudancas: Partial<DadosDaConta> = {}): DadosDaConta {
  return {
    descricao: 'Internet',
    digitos: '9990',
    categoriaId: 'categoria',
    primeiroVencimento: '2026-12-10',
    repeticao: 'MENSAL',
    parcelas: '',
    meses: null,
    ...mudancas,
  }
}

describe('validação da conta (#305)', () => {
  it('uma conta completa não tem erros', () => {
    expect(validarConta(dados(), HOJE)).toEqual({})
  })

  it('confere os campos com as mensagens da API', () => {
    expect(
      validarConta(
        dados({
          descricao: '  ',
          digitos: '',
          categoriaId: null,
          primeiroVencimento: '',
        }),
        HOJE,
      ),
    ).toEqual({
      descricao: 'A descrição é obrigatória.',
      valor: 'O valor deve ser maior que zero.',
      categoriaId: 'A categoria é obrigatória.',
      primeiroVencimento: 'O vencimento é obrigatório.',
    })
  })

  it('o vencimento vai de 1 ano atrás a 2 anos à frente', () => {
    const mensagem = 'O vencimento deve estar entre 07/12/2025 e 07/12/2028.'
    expect(
      validarConta(dados({ primeiroVencimento: '2025-12-06' }), HOJE),
    ).toEqual({
      primeiroVencimento: mensagem,
    })
    expect(
      validarConta(dados({ primeiroVencimento: '2028-12-08' }), HOJE),
    ).toEqual({
      primeiroVencimento: mensagem,
    })
    expect(
      validarConta(dados({ primeiroVencimento: '2025-12-07' }), HOJE),
    ).toEqual({})
  })

  it('na edição, um vencimento antigo que não mudou continua valendo', () => {
    const antigo = dados({ primeiroVencimento: '2024-03-05' })
    expect(validarConta(antigo, HOJE, '2024-03-05')).toEqual({})
    expect(validarConta(antigo, HOJE, '2024-03-06')).toHaveProperty(
      'primeiroVencimento',
    )
  })

  it('a parcelada pede de 2 a 120 vezes', () => {
    const mensagem = 'Informe em quantas vezes, de 2 a 120.'
    for (const parcelas of ['', '1', '121', 'abc']) {
      expect(
        validarConta(dados({ repeticao: 'PARCELADA', parcelas }), HOJE),
      ).toEqual({
        parcelas: mensagem,
      })
    }
    expect(
      validarConta(dados({ repeticao: 'PARCELADA', parcelas: '10' }), HOJE),
    ).toEqual({})
    // Fora da parcelada, o campo não conta.
    expect(
      validarConta(dados({ repeticao: 'MENSAL', parcelas: '1' }), HOJE),
    ).toEqual({})
  })

  it('a de todo mês com fim pede de 2 a 120 meses (#400)', () => {
    for (const meses of ['', '1', '121']) {
      expect(validarConta(dados({ meses }), HOJE)).toEqual({
        meses: 'Informe por quantos meses, de 2 a 120.',
      })
    }
    expect(validarConta(dados({ meses: '12' }), HOJE)).toEqual({})
    // Nas outras repetições, o campo não conta.
    expect(
      validarConta(dados({ repeticao: 'ANUAL', meses: '1' }), HOJE),
    ).toEqual({})
  })

  it('a descrição tem no máximo 255 caracteres', () => {
    expect(validarConta(dados({ descricao: 'a'.repeat(256) }), HOJE)).toEqual({
      descricao: 'A descrição deve ter no máximo 255 caracteres.',
    })
  })
})
