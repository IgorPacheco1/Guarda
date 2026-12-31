import { describe, expect, it } from 'vitest'
import { OPCOES_PADRAO } from '../preferencias/opcoesDoCalendario.ts'
import { CATEGORIA_DO_SALARIO, vencimento } from '../testes/dados.ts'
import { eventosDoCalendario } from './previaDoCalendario.ts'

const HOJE = '2026-12-07'

describe('prévia de "Adicionar ao calendário" (#310)', () => {
  const internet = vencimento({ vencimento: '2027-01-07' })
  const internetAtrasada = vencimento({
    vencimento: '2026-12-01',
    situacao: 'ATRASADA',
  })
  const internetPaga = vencimento({
    vencimento: '2026-12-07',
    situacao: 'PAGA',
  })
  const salario = vencimento({
    contaId: 'salario',
    descricao: 'Salário',
    valor: 4800,
    vencimento: '2026-12-10',
    categoria: CATEGORIA_DO_SALARIO,
  })
  const carro = vencimento({
    contaId: 'carro',
    descricao: 'Carro',
    valor: 310,
    vencimento: '2026-12-20',
    repeticao: 'PARCELADA',
    parcela: 3,
    parcelas: 10,
  })
  const todos = [internet, internetAtrasada, internetPaga, salario, carro]

  it('uma conta por evento, no próximo vencimento em aberto de hoje em diante', () => {
    const eventos = eventosDoCalendario(todos, OPCOES_PADRAO, HOJE)

    expect(eventos.map((e) => e.titulo.replace(/\s/g, ' '))).toEqual([
      'Receber Salário · R$ 4.800,00',
      'Pagar Carro · R$ 310,00',
      'Pagar Internet · R$ 99,90',
    ])
    expect(eventos[0]).toMatchObject({
      receita: true,
      quando: 'Dia inteiro · 10 de dez. · repete todo mês',
      detalhes: 'Salário · aviso 1 dia antes, às 9h',
    })
    expect(eventos[1]).toMatchObject({
      quando: 'Dia inteiro · 20 de dez. · repete por 8 meses',
      detalhes: 'Transporte · Parcela 3 de 10 · aviso 1 dia antes, às 9h',
    })
  })

  it('a de todo mês com fim diz quantos meses faltam (#400)', () => {
    const academia = (parcela: number) =>
      eventosDoCalendario(
        [vencimento({ vencimento: '2027-01-05', parcela, parcelas: 12 })],
        OPCOES_PADRAO,
        HOJE,
      )[0]

    expect(academia(3)).toMatchObject({
      quando: 'Dia inteiro · 5 de jan. · repete por 10 meses',
      detalhes: 'Transporte · Mês 3 de 12 · aviso 1 dia antes, às 9h',
    })
    expect(academia(12).quando).toBe('Dia inteiro · 5 de jan. · último mês')
  })

  it('segue as opções: tipos, valor no título e detalhes', () => {
    const eventos = eventosDoCalendario(
      todos,
      {
        ...OPCOES_PADRAO,
        aReceber: false,
        valorNoTitulo: false,
        detalhes: false,
      },
      HOJE,
    )

    expect(eventos.map((e) => e.titulo)).toEqual([
      'Pagar Carro',
      'Pagar Internet',
    ])
    expect(eventos[0].detalhes).toBe('aviso 1 dia antes, às 9h')
  })

  it('o cartão entra entre as a pagar, todo mês e sem o valor (#409)', () => {
    const roxinho = {
      cartaoId: 'c1',
      apelido: 'Roxinho',
      vencimento: '2026-12-15',
    }
    const eventos = eventosDoCalendario([salario, carro], OPCOES_PADRAO, HOJE, [
      roxinho,
    ])
    expect(eventos.map((e) => e.contaId)).toEqual([
      'salario',
      'cartao-c1',
      'carro',
    ])
    expect(eventos[1]).toMatchObject({
      titulo: 'Pagar fatura Roxinho',
      quando: 'Dia inteiro · 15 de dez. · repete todo mês',
      detalhes: 'Cartão de crédito · aviso 1 dia antes, às 9h',
    })
    expect(
      eventosDoCalendario([], { ...OPCOES_PADRAO, aPagar: false }, HOJE, [
        roxinho,
      ]),
    ).toEqual([])
  })
})
