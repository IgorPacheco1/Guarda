import { describe, expect, it } from 'vitest'
import type { LinhaDaPrevia } from '../api/tipos.ts'
import { MERCADO, SALARIO, TRANSPORTE } from '../testes/dados.ts'
import {
  descricaoNormalizada,
  iguais,
  itensDaPrevia,
  mesMaisRecente,
  motivoDaRevisao,
  trocarCategoria,
} from './revisao.ts'

function linha(dados: Partial<LinhaDaPrevia>): LinhaDaPrevia {
  return {
    data: '2026-11-10',
    descricao: 'PADARIA',
    valor: 10,
    tipo: 'DESPESA',
    categoriaSugerida: TRANSPORTE,
    situacao: 'NOVO',
    ...dados,
  }
}

function itens(...linhas: LinhaDaPrevia[]) {
  return itensDaPrevia({
    origem: 'x',
    de: '',
    ate: '',
    deCartao: false,
    lancamentos: linhas,
  })
}

describe('revisão da importação (#278)', () => {
  it('a descrição é comparada sem acento, maiúsculas e espaços a mais', () => {
    expect(descricaoNormalizada('  Pão   de Açúcar ')).toBe('pao de acucar')
    expect(descricaoNormalizada(undefined)).toBe('')
  })

  it('"iguais" exige a mesma descrição e o mesmo tipo; sem descrição, nenhum', () => {
    const lista = itens(
      linha({ descricao: 'PIX' }),
      linha({ descricao: 'pix' }),
      linha({ descricao: 'PIX', tipo: 'RECEITA', categoriaSugerida: SALARIO }),
      linha({ descricao: undefined }),
      linha({ descricao: '  ' }),
    )

    expect(iguais(lista, lista[0]).map((i) => i.chave)).toEqual([1])
    expect(iguais(lista, lista[3])).toEqual([])
  })

  it('trocar uma chave que não existe não muda nada', () => {
    const lista = itens(linha({}))

    expect(trocarCategoria(lista, 9, MERCADO, true)).toBe(lista)
  })

  it('o mês de "Ver no Mês" é o do lançamento mais recente', () => {
    expect(
      mesMaisRecente([
        { valor: 1, data: '2026-10-31', categoriaId: 'x' },
        { valor: 1, data: '2026-12-01', categoriaId: 'x' },
        { valor: 1, data: '2026-11-15', categoriaId: 'x' },
      ]),
    ).toBe('2026-12')
  })

  it('o motivo do "talvez já lançado" usa a categoria quando o parecido não tem descrição', () => {
    const [item] = itens(
      linha({
        situacao: 'TALVEZ_JA_LANCADO',
        parecido: {
          id: 'p',
          data: '2026-11-02',
          valor: 5,
          categoria: 'Mercado',
        },
      }),
    )

    expect(motivoDaRevisao(item)).toMatch(
      /^Talvez já lançado: "Mercado", 02\/11\/2026/,
    )
    expect(motivoDaRevisao(itens(linha({}))[0])).toBeUndefined()
  })
})
