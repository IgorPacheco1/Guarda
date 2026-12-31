import { describe, expect, it } from 'vitest'
import type { LinhaDaPrevia, PreviaDaImportacao } from '../api/tipos.ts'
import { cartao, MERCADO } from '../testes/dados.ts'
import {
  faturasParaImportar,
  faturaSugerida,
  outraFaturaPelasDatas,
} from './destino.ts'
import { itensDaPrevia, motivoDaRevisao, paraSalvar } from './revisao.ts'

function previa(...linhas: Partial<LinhaDaPrevia>[]): PreviaDaImportacao {
  return {
    origem: 'x',
    de: '',
    ate: '',
    deCartao: true,
    lancamentos: linhas.map((dados) => ({
      data: '2026-12-10',
      valor: 10,
      tipo: 'DESPESA',
      categoriaSugerida: MERCADO,
      situacao: 'NOVO',
      parcela: 1,
      totalDeParcelas: 1,
      ...dados,
    })),
  }
}

describe('a fatura do arquivo (#410)', () => {
  it('sugere a que falta pagar ou a aberta, e oferece da aberta para trás', () => {
    expect(faturaSugerida(cartao())).toBe('2027-01')
    expect(faturaSugerida(cartao({ faturaAPagar: null }))).toBe('2027-02')
    const meses = faturasParaImportar(cartao())
    expect(meses.slice(0, 3)).toEqual(['2027-02', '2027-01', '2026-12'])
    expect(meses).toHaveLength(24)
  })

  /** O cartão fecha 28 e vence 5: 10/12 é da fatura de janeiro. */
  it('avisa quando a maioria das compras à vista é de outra fatura', () => {
    const daSeguinte = { data: '2026-12-29' }
    expect(outraFaturaPelasDatas(previa({}), cartao(), '2027-01')).toBeNull()
    expect(outraFaturaPelasDatas(previa({}), cartao(), '2026-12')).toBe(
      '2027-01',
    )
    expect(
      outraFaturaPelasDatas(
        previa({}, {}, daSeguinte, { parcela: 2, totalDeParcelas: 3 }),
        cartao(),
        '2027-01',
      ),
    ).toBeNull()
    // Meio a meio não dá para saber; só o pagamento e as parcelas, também não.
    expect(
      outraFaturaPelasDatas(previa({}, daSeguinte), cartao(), '2026-12'),
    ).toBeNull()
    expect(
      outraFaturaPelasDatas(
        previa(
          { situacao: 'PAGAMENTO_DA_FATURA', tipo: 'RECEITA' },
          { parcela: 2, totalDeParcelas: 3 },
        ),
        cartao(),
        '2026-12',
      ),
    ).toBeNull()
  })

  it('o que está fora do cartão vai marcado e com o id; o pagamento, desmarcado', () => {
    const itens = itensDaPrevia(
      previa(
        { parcela: 2, totalDeParcelas: 10 },
        {
          situacao: 'FORA_DO_CARTAO',
          parecido: {
            id: 'antigo',
            data: '2026-12-10',
            valor: 10,
            categoria: 'Mercado',
          },
        },
        { situacao: 'PAGAMENTO_DA_FATURA', tipo: 'RECEITA' },
        { situacao: 'PAGAMENTO_DA_FATURA' },
      ),
    )
    expect(itens.map((i) => i.marcado)).toEqual([true, true, false, false])
    expect(paraSalvar(itens)).toMatchObject([
      { parcela: 2, totalDeParcelas: 10, lancamentoId: undefined },
      { lancamentoId: 'antigo' },
    ])
    expect(motivoDaRevisao(itens[1])).toContain('passa para o cartão')
    expect(motivoDaRevisao(itens[2])).toContain('não uma compra')
    expect(motivoDaRevisao(itens[3])).toContain('conta de novo')
  })
})
