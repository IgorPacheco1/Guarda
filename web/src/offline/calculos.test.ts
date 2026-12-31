import { describe, expect, it } from 'vitest'
import {
  cartao as cartaoDeTeste,
  fatura as faturaDeTeste,
  SALARIO,
  TRANSPORTE,
  transacao,
  vencimento,
} from '../testes/dados.ts'
import { cartao, fatura, faturasDoPeriodo } from './calculos.ts'
import {
  filtrar,
  pagina,
  percentual,
  resumo,
  resumoDiario,
  resumoMensal,
  saldo,
  vencimentosDoPeriodo,
} from './calculos.ts'
import { mesesGuardadosEmTexto, textoDaFaixa } from './textoDaFaixa.ts'

const NOVEMBRO = { de: '2026-11-01', ate: '2026-11-30' }

function categoriaDe(categoria: typeof SALARIO) {
  const { id, nome, tipo, icone, cor } = categoria
  return { id, nome, tipo, icone, cor }
}

const SALARIO_RESUMO = categoriaDe(SALARIO)
const TRANSPORTE_RESUMO = categoriaDe(TRANSPORTE)

describe('as contas da API refeitas no app, sem internet (#336)', () => {
  it('o saldo soma em centavos, sem erro de arredondamento', () => {
    const transacoes = [
      transacao({ id: 'a', data: '2026-11-02', valor: 0.1 }),
      transacao({ id: 'b', data: '2026-11-03', valor: 0.2 }),
      transacao({
        id: 'c',
        data: '2026-11-05',
        valor: 1000,
        categoria: SALARIO_RESUMO,
      }),
      // Fora do período: não entra.
      transacao({ id: 'd', data: '2026-12-01', valor: 50 }),
    ]

    expect(saldo(transacoes, NOVEMBRO)).toEqual({
      de: '2026-11-01',
      ate: '2026-11-30',
      receitas: 1000,
      despesas: 0.3,
      saldo: 999.7,
    })
  })

  it('o percentual arredonda como o backend (HALF_UP, uma casa)', () => {
    // 667 de 2000 = 33,35 % → 33,4 (e não 33,3).
    expect(percentual(667, 2000)).toBe(33.4)
    expect(percentual(1, 3)).toBe(33.3)
    expect(percentual(2, 3)).toBe(66.7)
    expect(percentual(5, 5)).toBe(100)
  })

  it('o resumo ordena da categoria que mais somou para a que menos (empate: pelo nome)', () => {
    const transacoes = [
      transacao({ id: 'a', data: '2026-11-02', valor: 30 }),
      transacao({
        id: 'b',
        data: '2026-11-03',
        valor: 70,
        categoria: TRANSPORTE_RESUMO,
      }),
      transacao({ id: 'c', data: '2026-11-04', valor: 40 }),
      transacao({
        id: 'd',
        data: '2026-11-04',
        valor: 500,
        categoria: SALARIO_RESUMO,
      }),
    ]

    const { receitas, despesas } = resumo(transacoes, NOVEMBRO)

    expect(despesas.total).toBe(140)
    // Mercado (70, 2 lançamentos) empata com Transporte (70, 1): vence o nome.
    expect(
      despesas.categorias.map(({ nome, total, quantidade, percentual: p }) => ({
        nome,
        total,
        quantidade,
        p,
      })),
    ).toEqual([
      { nome: 'Mercado', total: 70, quantidade: 2, p: 50 },
      { nome: 'Transporte', total: 70, quantidade: 1, p: 50 },
    ])
    expect(receitas).toEqual({
      total: 500,
      categorias: [
        {
          id: SALARIO.id,
          nome: SALARIO.nome,
          icone: SALARIO.icone,
          cor: SALARIO.cor,
          total: 500,
          quantidade: 1,
          percentual: 100,
        },
      ],
    })
  })

  it('o gasto por dia tem um item por dia, com zero nos dias sem despesa', () => {
    const transacoes = [
      transacao({ id: 'a', data: '2026-11-02', valor: 10.5 }),
      transacao({ id: 'b', data: '2026-11-02', valor: 4.5 }),
      transacao({
        id: 'c',
        data: '2026-11-03',
        valor: 900,
        categoria: SALARIO_RESUMO,
      }),
    ]

    const diario = resumoDiario(transacoes, NOVEMBRO)

    expect(diario.total).toBe(15)
    expect(diario.dias).toHaveLength(30)
    expect(diario.dias[0]).toEqual({ data: '2026-11-01', total: 0 })
    expect(diario.dias[1]).toEqual({ data: '2026-11-02', total: 15 })
    expect(diario.dias[2]).toEqual({ data: '2026-11-03', total: 0 })
    expect(diario.dias[29]).toEqual({ data: '2026-11-30', total: 0 })
  })

  it('os totais por mês têm zero nos meses vazios e batem com o saldo (#399)', () => {
    const transacoes = [
      transacao({ id: 'a', data: '2026-10-31', valor: 999 }), // fora
      transacao({ id: 'b', data: '2026-11-01', valor: 0.1 }),
      transacao({ id: 'c', data: '2026-11-30', valor: 0.2 }),
      transacao({
        id: 'd',
        data: '2027-01-05',
        valor: 1000,
        categoria: SALARIO_RESUMO,
      }),
    ]
    const periodo = { de: '2026-11-01', ate: '2027-01-31' }

    expect(resumoMensal(transacoes, periodo)).toEqual({
      ...saldo(transacoes, periodo),
      meses: [
        { mes: '2026-11', receitas: 0, despesas: 0.3, saldo: -0.3 },
        { mes: '2026-12', receitas: 0, despesas: 0, saldo: 0 },
        { mes: '2027-01', receitas: 1000, despesas: 0, saldo: 1000 },
      ],
    })
  })

  it('a página vem da mais recente para a mais antiga, como a API', () => {
    // A cópia vem da mais antiga para a mais recente.
    const transacoes = ['a', 'b', 'c', 'd', 'e'].map((id, i) =>
      transacao({ id, data: `2026-11-0${i + 1}` }),
    )

    const primeira = pagina(transacoes, 1, 2)
    const ultima = pagina(transacoes, 3, 2)

    expect(primeira.itens.map(({ id }) => id)).toEqual(['e', 'd'])
    expect(primeira.temMais).toBe(true)
    expect(ultima.itens.map(({ id }) => id)).toEqual(['a'])
    expect(ultima.temMais).toBe(false)
  })

  it('os vencimentos refazem a situação com a data de hoje e trazem as atrasadas de até 1 ano', () => {
    const vencimentos = [
      // Em aberto na hora da cópia, mas já passou: vira atrasada.
      vencimento({ vencimento: '2026-11-05', situacao: 'EM_ABERTO' }),
      // Paga continua paga.
      vencimento({ vencimento: '2026-11-08', situacao: 'PAGA' }),
      vencimento({ vencimento: '2026-11-20', situacao: 'EM_ABERTO' }),
      // De antes do período: só a atrasada de até 1 ano entra.
      vencimento({ vencimento: '2026-10-05', situacao: 'ATRASADA' }),
      vencimento({ vencimento: '2025-11-01', situacao: 'ATRASADA' }),
      // Depois do período: fora.
      vencimento({ vencimento: '2026-12-05', situacao: 'EM_ABERTO' }),
    ]

    const doMes = vencimentosDoPeriodo(vencimentos, NOVEMBRO, '2026-11-10')

    expect(
      doMes.map(({ vencimento: dia, situacao }) => `${dia} ${situacao}`),
    ).toEqual([
      '2026-11-05 ATRASADA',
      '2026-11-08 PAGA',
      '2026-11-20 EM_ABERTO',
      '2026-10-05 ATRASADA',
    ])
  })
})

describe('texto da faixa "Sem internet" (#336)', () => {
  const agora = new Date(2026, 11, 10, 14, 0)

  it('diz hoje, ontem ou a data, com a hora local', () => {
    expect(
      textoDaFaixa(new Date(2026, 11, 10, 13, 50).toISOString(), agora),
    ).toBe('Sem internet · dados de hoje, 13:50')
    expect(
      textoDaFaixa(new Date(2026, 11, 9, 21, 10).toISOString(), agora),
    ).toBe('Sem internet · dados de ontem, 21:10')
    expect(textoDaFaixa(new Date(2026, 11, 8, 9, 0).toISOString(), agora)).toBe(
      'Sem internet · dados de 08/12, 09:00',
    )
  })
})

describe('a busca sobre a cópia, com os filtros da API (#338)', () => {
  const transacoes = [
    transacao({
      id: 'a',
      data: '2026-01-10',
      valor: 64.9,
      descricao: 'Mercado do bairro',
    }),
    transacao({
      id: 'b',
      data: '2026-06-02',
      valor: 212.4,
      descricao: 'MERCADO Bom Preço',
    }),
    transacao({ id: 'c', data: '2026-06-05', valor: 30, descricao: null }),
    transacao({
      id: 'd',
      data: '2026-11-05',
      valor: 4800,
      descricao: 'Salário de novembro',
      categoria: SALARIO_RESUMO,
    }),
    transacao({
      id: 'e',
      data: '2026-11-08',
      valor: 12.5,
      descricao: 'Ônibus',
      categoria: TRANSPORTE_RESUMO,
    }),
  ]
  const ids = (filtradas: typeof transacoes) => filtradas.map(({ id }) => id)

  it('texto contido na descrição, sem diferenciar maiúsculas; sem descrição não passa', () => {
    expect(ids(filtrar(transacoes, { descricao: 'mercado' }))).toEqual([
      'a',
      'b',
    ])
    expect(ids(filtrar(transacoes, { descricao: 'nada' }))).toEqual([])
  })

  it('tipo e categoria', () => {
    expect(ids(filtrar(transacoes, { tipo: 'RECEITA' }))).toEqual(['d'])
    expect(ids(filtrar(transacoes, { categoriaId: TRANSPORTE.id }))).toEqual([
      'e',
    ])
  })

  it('valor mínimo e máximo, com as pontas incluídas', () => {
    expect(
      ids(filtrar(transacoes, { valorMinimo: 30, valorMaximo: 212.4 })),
    ).toEqual(['a', 'b', 'c'])
  })

  it('período com as duas pontas, e tudo junto', () => {
    expect(
      ids(
        filtrar(transacoes, {
          periodo: { de: '2026-06-01', ate: '2026-11-05' },
        }),
      ),
    ).toEqual(['b', 'c', 'd'])
    expect(
      ids(
        filtrar(transacoes, {
          periodo: { de: '2026-01-01', ate: '2026-12-31' },
          tipo: 'DESPESA',
          descricao: 'mercado',
          valorMaximo: 100,
        }),
      ),
    ).toEqual(['a'])
  })
})

describe('os meses guardados em texto (#338)', () => {
  it('junta o ano quando é o mesmo, e repete quando muda', () => {
    expect(mesesGuardadosEmTexto(['2026-01', '2026-06', '2026-12'])).toBe(
      'janeiro a dezembro de 2026',
    )
    expect(mesesGuardadosEmTexto(['2025-02', '2026-01'])).toBe(
      'fevereiro de 2025 a janeiro de 2026',
    )
  })
})

/** O cartão fecha 28 e vence 5. Na hora da cópia (31/12), a de janeiro estava fechada, e a de fevereiro, aberta. */
describe('os cartões da cópia, com a data de hoje (#411)', () => {
  const DE_JANEIRO = faturaDeTeste()
  const DE_FEVEREIRO = faturaDeTeste({
    mes: '2027-02',
    total: 241.7,
    situacao: 'ABERTA',
  })
  const FATURAS = [DE_JANEIRO, DE_FEVEREIRO]
  const CARTAO = cartaoDeTeste()

  it('a situação da fatura acompanha o dia, e um mês sem compras tem total zero', () => {
    const situacao = (mes: string, hoje: string) =>
      fatura(CARTAO, FATURAS, mes, hoje).situacao
    expect(situacao('2027-01', '2027-01-05')).toBe('FECHADA')
    expect(situacao('2027-01', '2027-01-06')).toBe('ATRASADA')
    expect(situacao('2027-02', '2027-01-28')).toBe('FECHADA')
    expect(fatura(CARTAO, FATURAS, '2027-03', '2027-01-05')).toMatchObject({
      situacao: 'FUTURA',
      total: 0,
      compras: [],
      vencimento: '2027-03-05',
    })
  })

  it('o cartão troca a aberta e a que falta pagar quando a fatura vira', () => {
    expect(cartao(CARTAO, FATURAS, '2026-12-31')).toEqual(CARTAO)
    const paga = {
      ...DE_JANEIRO,
      situacao: 'PAGA' as const,
      pagaEm: '2027-01-04',
    }
    const depois = cartao(
      { ...CARTAO, faturaAPagar: null },
      [paga, DE_FEVEREIRO],
      '2027-01-28',
    )
    expect(depois.faturaAPagar?.mes).toBe('2027-02')
    expect(depois.faturaAberta).toMatchObject({ mes: '2027-03', total: 0 })
  })

  it('entre as contas, as do período e as atrasadas, só dos cartões marcados', () => {
    const doPeriodo = (cartoes = [CARTAO]) =>
      faturasDoPeriodo(
        cartoes,
        FATURAS,
        { de: '2027-02-01', ate: '2027-02-28' },
        '2027-01-10',
      ).map(({ mes, situacao }) => [mes, situacao])
    expect(doPeriodo()).toEqual([
      ['2027-01', 'ATRASADA'],
      ['2027-02', 'ABERTA'],
    ])
    expect(doPeriodo([{ ...CARTAO, nasProximasContas: false }])).toEqual([])
  })
})
