import { describe, expect, it } from 'vitest'
import { CATEGORIA_DO_SALARIO, vencimento } from '../testes/dados.ts'
import {
  contasConcluidas,
  contasDoMes,
  contasEmAberto,
  diasEntre,
  periodoDaTela,
  proximoEmAberto,
  situacaoEmTexto,
  somarDias,
  somarMeses,
  textoDaRepeticao,
  textoDoDia,
  totaisAte,
  ultimoVencimento,
  vencimentosDaRegra,
} from './vencimentos.ts'

describe('datas das contas (#305)', () => {
  it('soma meses como a API: o dia que não existe cai no último dia do mês', () => {
    expect(somarMeses('2026-01-31', 1)).toBe('2026-02-28')
    expect(somarMeses('2028-01-31', 1)).toBe('2028-02-29')
    expect(somarMeses('2026-01-31', 2)).toBe('2026-03-31')
    expect(somarMeses('2026-11-15', 2)).toBe('2027-01-15')
    expect(somarMeses('2026-01-15', -2)).toBe('2025-11-15')
    expect(ultimoVencimento('2026-10-20', 10)).toBe('2027-07-20')
  })

  it('soma dias atravessando o mês e o ano', () => {
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02')
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('calcula os vencimentos da regra a partir do primeiro, como a API', () => {
    const doDia31 = vencimentosDaRegra(
      {
        primeiroVencimento: '2026-01-31',
        repeticao: 'MENSAL',
        parcelas: null,
        meses: null,
      },
      '2026-02-01',
      '2026-05-31',
    ).map((v) => v.data)
    expect(doDia31).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ])

    expect(
      vencimentosDaRegra(
        {
          primeiroVencimento: '2026-10-20',
          repeticao: 'PARCELADA',
          parcelas: 3,
          meses: null,
        },
        '2026-11-01',
        '2027-12-31',
      ),
    ).toEqual([
      { data: '2026-11-20', parcela: 2 },
      { data: '2026-12-20', parcela: 3 },
    ])

    expect(
      vencimentosDaRegra(
        {
          primeiroVencimento: '2024-02-29',
          repeticao: 'ANUAL',
          parcelas: null,
          meses: null,
        },
        '2025-01-01',
        '2028-12-31',
      ).map((v) => v.data),
    ).toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'])

    const umaVez = {
      primeiroVencimento: '2026-12-10',
      repeticao: 'NAO_REPETE',
      parcelas: null,
      meses: null,
    } as const
    expect(vencimentosDaRegra(umaVez, '2026-12-01', '2026-12-31')).toEqual([
      { data: '2026-12-10', parcela: null },
    ])
    expect(vencimentosDaRegra(umaVez, '2026-12-11', '2026-12-31')).toEqual([])
  })
})

describe('textos da lista das contas (#305)', () => {
  it('escreve a repetição', () => {
    expect(textoDaRepeticao(vencimento({ repeticao: 'MENSAL' }))).toBe(
      'Todo mês',
    )
    expect(
      textoDaRepeticao(
        vencimento({ repeticao: 'MENSAL', parcela: 3, parcelas: 12 }),
      ),
    ).toBe('Todo mês, 3 de 12')
    expect(textoDaRepeticao(vencimento({ repeticao: 'ANUAL' }))).toBe(
      'Todo ano',
    )
    expect(
      textoDaRepeticao(
        vencimento({ repeticao: 'PARCELADA', parcela: 3, parcelas: 10 }),
      ),
    ).toBe('Parcela 3 de 10')
    expect(textoDaRepeticao(vencimento({ repeticao: 'NAO_REPETE' }))).toBeNull()
  })

  it('a de todo mês com fim vem numerada e para no último mês (#400)', () => {
    expect(
      vencimentosDaRegra(
        {
          primeiroVencimento: '2026-12-31',
          repeticao: 'MENSAL',
          parcelas: null,
          meses: 3,
        },
        '2026-01-01',
        '2030-12-31',
      ),
    ).toEqual([
      { data: '2026-12-31', parcela: 1 },
      { data: '2027-01-31', parcela: 2 },
      { data: '2027-02-28', parcela: 3 },
    ])
  })

  it('escreve o dia: hoje, amanhã, dd/mm e, em outro ano, com o ano', () => {
    expect(textoDoDia('2026-12-07', '2026-12-07')).toBe('Hoje')
    expect(textoDoDia('2026-12-08', '2026-12-07')).toBe('Amanhã')
    expect(textoDoDia('2026-12-20', '2026-12-07')).toBe('20/12')
    expect(textoDoDia('2027-01-15', '2026-12-07')).toBe('15/01/2027')
  })

  it('pede à API do começo do mês passado até daqui a 1 ano', () => {
    expect(periodoDaTela('2026-12-07')).toEqual({
      de: '2026-11-01',
      ate: '2027-12-07',
    })
    expect(periodoDaTela('2026-01-15')).toEqual({
      de: '2025-12-01',
      ate: '2027-01-15',
    })
  })
})

describe('montagem da tela Contas (#305)', () => {
  const HOJE = '2026-12-07'
  const aluguelAtrasado = vencimento({
    contaId: 'aluguel',
    descricao: 'Aluguel',
    valor: 1200,
    vencimento: '2026-12-05',
    situacao: 'ATRASADA',
  })
  const aluguelDeJaneiro = vencimento({
    contaId: 'aluguel',
    descricao: 'Aluguel',
    valor: 1200,
    vencimento: '2027-01-05',
  })
  const internetHoje = vencimento({ contaId: 'internet', vencimento: HOJE })
  const internetDeJaneiro = vencimento({
    contaId: 'internet',
    vencimento: '2027-01-07',
  })
  const salario = vencimento({
    contaId: 'salario',
    descricao: 'Salário',
    valor: 4800,
    vencimento: '2026-12-13',
    categoria: CATEGORIA_DO_SALARIO,
  })
  const ipva = vencimento({
    contaId: 'ipva',
    descricao: 'IPVA',
    valor: 40.9,
    vencimento: '2027-01-15',
    repeticao: 'ANUAL',
  })
  const pagaEmNovembro = vencimento({
    contaId: 'internet',
    vencimento: '2026-11-07',
    situacao: 'PAGA',
    pagamento: { transacaoId: 't1', valor: 104.5, data: '2026-11-08' },
  })
  const todos = [
    ipva,
    internetDeJaneiro,
    salario,
    aluguelDeJaneiro,
    pagaEmNovembro,
    internetHoje,
    aluguelAtrasado,
  ]

  it('em aberto: as atrasadas e o próximo vencimento de cada conta sem atraso', () => {
    const { atrasadas, estaSemana, maisAdiante } = contasEmAberto(todos, HOJE)

    expect(atrasadas).toEqual([aluguelAtrasado])
    // A semana vai até daqui a 6 dias (13/12, incluído).
    expect(estaSemana).toEqual([internetHoje, salario])
    // A internet de janeiro e o aluguel de janeiro não repetem: cada conta aparece uma vez.
    expect(maisAdiante).toEqual([ipva])
  })

  it('concluídas: só as pagas, a mais recente primeiro', () => {
    const outraPaga = vencimento({
      ...pagaEmNovembro,
      vencimento: '2026-12-01',
    })
    expect(contasConcluidas([pagaEmNovembro, internetHoje, outraPaga])).toEqual(
      [outraPaga, pagaEmNovembro],
    )
  })

  it('soma o que falta pagar e receber até o fim do mês, atrasadas incluídas', () => {
    expect(totaisAte(todos, '2026-12-31')).toEqual({
      aPagar: 1299.9, // aluguel atrasado + internet de hoje
      aReceber: 4800,
    })
  })

  it('soma em centavos, sem erro de arredondamento', () => {
    const centavos = [0.1, 0.2, 0.3].map((valor) => vencimento({ valor }))
    expect(totaisAte(centavos, '2026-12-31').aPagar).toBe(0.6)
  })
})

describe('cartão das próximas contas no Mês (#308)', () => {
  const HOJE = '2026-12-07'

  it('conta os dias entre duas datas, atravessando o ano', () => {
    expect(diasEntre('2026-12-05', HOJE)).toBe(2)
    expect(diasEntre(HOJE, '2027-01-01')).toBe(25)
    expect(diasEntre(HOJE, HOJE)).toBe(0)
  })

  it('no mês atual: as atrasadas (de qualquer mês) e as que ainda vencem neste mês', () => {
    const atrasadaDeNovembro = vencimento({
      contaId: 'a',
      vencimento: '2026-11-20',
      situacao: 'ATRASADA',
    })
    const hoje = vencimento({ contaId: 'b', vencimento: HOJE })
    const paga = vencimento({
      contaId: 'c',
      vencimento: '2026-12-06',
      situacao: 'PAGA',
    })
    const janeiro = vencimento({ contaId: 'd', vencimento: '2027-01-05' })
    expect(
      contasDoMes([janeiro, hoje, paga, atrasadaDeNovembro], '2026-12', HOJE),
    ).toEqual([atrasadaDeNovembro, hoje])
  })

  it('em outro mês: todos os vencimentos daquele mês', () => {
    const paga = vencimento({
      contaId: 'c',
      vencimento: '2026-11-06',
      situacao: 'PAGA',
    })
    const atrasada = vencimento({
      contaId: 'a',
      vencimento: '2026-11-02',
      situacao: 'ATRASADA',
    })
    const outubro = vencimento({
      contaId: 'o',
      vencimento: '2026-10-20',
      situacao: 'ATRASADA',
    })
    expect(contasDoMes([paga, outubro, atrasada], '2026-11', HOJE)).toEqual([
      atrasada,
      paga,
    ])
  })

  it('escreve a situação, com o verbo de pagar ou receber', () => {
    const texto = (dados: Parameters<typeof vencimento>[0]) =>
      situacaoEmTexto(vencimento(dados), HOJE)
    expect(texto({ vencimento: '2026-12-05', situacao: 'ATRASADA' })).toEqual({
      texto: 'Atrasada há 2 dias',
      atrasada: true,
    })
    expect(
      texto({ vencimento: '2026-12-06', situacao: 'ATRASADA' }).texto,
    ).toBe('Atrasada desde ontem')
    expect(texto({ vencimento: HOJE }).texto).toBe('Vence hoje')
    expect(texto({ vencimento: '2026-12-08' }).texto).toBe('Vence amanhã')
    expect(
      texto({ vencimento: '2026-12-10', categoria: CATEGORIA_DO_SALARIO })
        .texto,
    ).toBe('Recebe em 3 dias · 10/12')
    expect(texto({ vencimento: '2026-12-28' }).texto).toBe('Vence em 28/12')
    expect(
      texto({
        situacao: 'PAGA',
        pagamento: { transacaoId: 't', valor: 1, data: '2026-12-01' },
      }).texto,
    ).toBe('Paga em 01/12')
  })

  it('acha o próximo vencimento em aberto da mesma conta', () => {
    const atual = vencimento({ vencimento: '2026-12-10' })
    expect(
      proximoEmAberto(
        [
          atual,
          vencimento({ vencimento: '2027-01-10', situacao: 'PAGA' }),
          vencimento({ vencimento: '2027-02-10' }),
          vencimento({ contaId: 'outra', vencimento: '2026-12-20' }),
        ],
        atual,
      ),
    ).toBe('2027-02-10')
    expect(proximoEmAberto([atual], atual)).toBeNull()
  })
})
