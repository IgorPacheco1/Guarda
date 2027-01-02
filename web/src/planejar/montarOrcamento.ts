import type { CategoriaNoOrcamento, Orcamento } from '../api/tipos.ts'
import type { Mes } from '../formatacao/datas.ts'

type Linha = Pick<
  CategoriaNoOrcamento,
  'id' | 'nome' | 'icone' | 'cor' | 'limite' | 'gasto'
>

const emCentavos = (valor: number) => Math.round(valor * 100)

/**
 * Monta o orçamento do mês com as mesmas regras da API (`OrcamentoService`, ADR-0046), para quando ela
 * não está: na demonstração. As contas são em centavos inteiros, sem erro de arredondamento, e a
 * porcentagem sempre arredonda para baixo.
 */
export function montarOrcamento(mes: Mes, linhas: Linha[]): Orcamento {
  const categorias = linhas
    .map((linha): CategoriaNoOrcamento => {
      const limite = emCentavos(linha.limite)
      const gasto = emCentavos(linha.gasto)
      return {
        ...linha,
        resta: (limite - gasto) / 100,
        percentual: percentual(gasto, limite),
        situacao:
          gasto > limite
            ? 'PASSOU'
            : gasto * 100 >= limite * 80
              ? 'PERTO_DO_LIMITE'
              : 'DENTRO',
      }
    })
    .sort(
      (a, b) =>
        b.percentual - a.percentual || a.nome.localeCompare(b.nome, 'pt-BR'),
    )
  const somar = (campo: 'limite' | 'gasto') =>
    categorias.reduce((soma, c) => soma + emCentavos(c[campo]), 0)
  const limite = somar('limite')
  const gasto = somar('gasto')
  return {
    mes,
    limite: limite / 100,
    gasto: gasto / 100,
    resta: (limite - gasto) / 100,
    percentual: percentual(gasto, limite),
    categorias,
  }
}

function percentual(gasto: number, limite: number): number {
  return limite === 0 ? 0 : Math.floor((gasto * 1000) / limite) / 10
}
