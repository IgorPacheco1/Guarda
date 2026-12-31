import { describe, expect, it } from 'vitest'
import type { LancamentoNaFila } from '../fila/banco.ts'
import { CATEGORIAS, MERCADO } from '../testes/dados.ts'
import { pendentesDoMes, textoDosAguardando } from './pendentes.ts'

function naFila(
  id: string,
  data: string,
  guardadoEm: number,
  situacao: LancamentoNaFila['situacao'] = 'pendente',
): LancamentoNaFila {
  return {
    id,
    corpo: { id, valor: 10, data, categoriaId: MERCADO.id },
    guardadoEm,
    situacao,
  }
}

describe('lançamentos aguardando envio no Mês (#337)', () => {
  it('só os pendentes do mês, do mais recente ao mais antigo, com a categoria guardada', () => {
    const fila = [
      naFila('a', '2026-11-03', 1),
      naFila('b', '2026-11-05', 2),
      naFila('c', '2026-11-05', 3),
      naFila('recusado', '2026-11-06', 4, 'recusado'),
      naFila('outubro', '2026-10-31', 5),
    ]

    const pendentes = pendentesDoMes(fila, '2026-11', CATEGORIAS)

    expect(pendentes.map(({ id }) => id)).toEqual(['c', 'b', 'a'])
    expect(pendentes[0].categoria?.nome).toBe(MERCADO.nome)
    expect(pendentes[0].descricao).toBeNull()
  })

  it('sem a categoria guardada, o item aparece mesmo assim', () => {
    const [pendente] = pendentesDoMes(
      [naFila('a', '2026-11-03', 1)],
      '2026-11',
      [],
    )

    expect(pendente.categoria).toBeUndefined()
  })

  it('a compra parcelada mostra em cada mês só a parcela dele (#411)', () => {
    const tenis = {
      ...naFila('tenis', '2026-11-30', 1),
      compra: {
        cartaoId: 'c',
        apelido: 'Roxinho',
        cor: 'roxo',
        parcelas: 3,
      },
    }
    tenis.corpo.valor = 100
    const doMes = (mes: string) => pendentesDoMes([tenis], mes, CATEGORIAS)

    expect(doMes('2026-11')).toMatchObject([
      { id: 'tenis', data: '2026-11-30', valor: 33.34 },
    ])
    expect(doMes('2027-01')).toMatchObject([
      {
        id: 'tenis:3',
        data: '2027-01-30',
        valor: 33.33,
        cartao: { apelido: 'Roxinho', parcela: 3, totalDeParcelas: 3 },
      },
    ])
    expect(doMes('2027-02')).toEqual([])
  })

  it('o texto do saldo fala no singular e no plural', () => {
    expect(textoDosAguardando(1)).toBe('Sem o lançamento aguardando envio')
    expect(textoDosAguardando(2)).toBe('Sem os 2 lançamentos aguardando envio')
  })
})
