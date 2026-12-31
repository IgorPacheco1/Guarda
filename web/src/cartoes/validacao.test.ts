import { describe, expect, it } from 'vitest'
import { validarCartao } from './validacao.ts'

const certo = { apelido: 'Roxinho', diaFechamento: '28', diaVencimento: '5' }

describe('validação do cartão', () => {
  it('aceita um cartão certo e um apelido com alguns números', () => {
    expect(validarCartao(certo)).toEqual({})
    expect(validarCartao({ ...certo, apelido: 'Final 1234' })).toEqual({})
  })

  it.each([
    '4111111111111111',
    'Meu 4111 1111 1111 1111',
    '4111-1111.1111/1111',
  ])('recusa o número do cartão no apelido: %s', (apelido) => {
    expect(validarCartao({ ...certo, apelido }).apelido).toContain(
      'Isso parece o número do cartão',
    )
  })

  it('pede os três campos e dias de 1 a 31', () => {
    expect(
      validarCartao({ apelido: ' ', diaFechamento: '', diaVencimento: '' }),
    ).toEqual({
      apelido: 'O apelido é obrigatório.',
      diaFechamento: 'O dia do fechamento é obrigatório.',
      diaVencimento: 'O dia do vencimento é obrigatório.',
    })
    expect(
      validarCartao({ ...certo, diaFechamento: '0', diaVencimento: '32' }),
    ).toEqual({
      diaFechamento: 'O dia do fechamento deve ser de 1 a 31.',
      diaVencimento: 'O dia do vencimento deve ser de 1 a 31.',
    })
  })
})
