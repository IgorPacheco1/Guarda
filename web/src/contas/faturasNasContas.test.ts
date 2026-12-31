import { describe, expect, it } from 'vitest'
import { cartao, faturaDoPeriodo, vencimento } from '../testes/dados.ts'
import {
  lembretesDosCartoes,
  vencimentoDaFaturaNaLista,
} from './faturasNasContas.ts'
import { contasEmAberto, totaisAte } from './vencimentos.ts'

describe('faturas entre as contas (#409)', () => {
  const aberta = faturaDoPeriodo({
    mes: '2027-02',
    vencimento: '2027-02-05',
    total: 100,
    situacao: 'ABERTA',
  })

  it('a fatura vira um vencimento a pagar; a paga traz o dia do pagamento', () => {
    expect(vencimentoDaFaturaNaLista(faturaDoPeriodo())).toMatchObject({
      descricao: 'Fatura Roxinho',
      valor: 570.2,
      situacao: 'EM_ABERTO',
      pagamento: null,
    })
    expect(vencimentoDaFaturaNaLista(aberta).situacao).toBe('EM_ABERTO')
    expect(
      vencimentoDaFaturaNaLista(
        faturaDoPeriodo({ situacao: 'PAGA', pagaEm: '2027-01-04' }),
      ),
    ).toMatchObject({
      situacao: 'PAGA',
      pagamento: { data: '2027-01-04', valor: 570.2 },
    })
  })

  it('entra uma vez só no "A pagar", e some do total depois de paga', () => {
    const internet = vencimento({ vencimento: '2027-01-10', valor: 99.8 })
    const com = (...faturas: ReturnType<typeof faturaDoPeriodo>[]) => [
      internet,
      ...faturas.map(vencimentoDaFaturaNaLista),
    ]
    expect(totaisAte(com(faturaDoPeriodo(), aberta), '2027-01-31').aPagar).toBe(
      670,
    )
    const paga = faturaDoPeriodo({ situacao: 'PAGA', pagaEm: '2027-01-04' })
    expect(totaisAte(com(paga, aberta), '2027-01-31').aPagar).toBe(99.8)
  })

  it('na lista em aberto, só a próxima fatura de cada cartão', () => {
    const { estaSemana, maisAdiante } = contasEmAberto(
      [aberta, faturaDoPeriodo()].map(vencimentoDaFaturaNaLista),
      '2027-01-02',
    )
    expect(estaSemana.map((v) => v.fatura?.mes)).toEqual(['2027-01'])
    expect(maisAdiante).toEqual([])
  })

  it('o lembrete é o próximo vencimento não pago, dos cartões em uso que aparecem nas contas', () => {
    const outros = [
      cartao({ id: 'fora', nasProximasContas: false }),
      cartao({ id: 'arquivado', arquivado: true }),
    ]
    const proximo = (
      faturas: ReturnType<typeof faturaDoPeriodo>[],
      hoje: string,
    ) =>
      lembretesDosCartoes([cartao(), ...outros], faturas, hoje).map(
        (l) => l.vencimento,
      )
    expect(proximo([faturaDoPeriodo()], '2027-01-05')).toEqual(['2027-01-05'])
    expect(proximo([], '2027-01-06')).toEqual(['2027-02-05'])
    expect(
      proximo([faturaDoPeriodo({ situacao: 'PAGA' })], '2027-01-02'),
    ).toEqual(['2027-02-05'])
  })
})
