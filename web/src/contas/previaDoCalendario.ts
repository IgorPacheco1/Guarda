import type { OpcoesDoCalendario } from '../api/contas.ts'
import type { Vencimento } from '../api/tipos.ts'
import { dataLocal } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'

/**
 * A prévia de "Adicionar ao calendário" (#310): como as contas vão aparecer no calendário do
 * aparelho, montada no app com as mesmas regras do `.ics` do servidor (#304): cada conta entra
 * uma vez, a partir do próximo vencimento em aberto de hoje em diante.
 */
export type EventoDaPrevia = {
  contaId: string
  receita: boolean
  titulo: string
  /** "Dia inteiro · 7 de jan. · repete todo mês". */
  quando: string
  /** "Contas da casa · aviso 1 dia antes, às 9h" (a categoria e a parcela só com `detalhes`). */
  detalhes: string
}

const formatoCurto = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
})

function repeticao(vencimento: Vencimento): string | null {
  switch (vencimento.repeticao) {
    case 'MENSAL':
      return 'repete todo mês'
    case 'ANUAL':
      return 'repete todo ano'
    case 'PARCELADA': {
      const faltam = (vencimento.parcelas ?? 0) - (vencimento.parcela ?? 0) + 1
      return faltam === 1 ? 'última parcela' : `repete por ${faltam} meses`
    }
    default:
      return null
  }
}

/** Os eventos que vão para o calendário, um por conta, do mais próximo para o mais distante. */
export function eventosDoCalendario(
  vencimentos: Vencimento[],
  opcoes: OpcoesDoCalendario,
  hoje: string,
): EventoDaPrevia[] {
  const primeiros = new Map<string, Vencimento>()
  const emOrdem = [...vencimentos].sort((a, b) =>
    a.vencimento < b.vencimento ? -1 : a.vencimento > b.vencimento ? 1 : 0,
  )
  for (const vencimento of emOrdem) {
    const receita = vencimento.categoria.tipo === 'RECEITA'
    if (receita ? !opcoes.aReceber : !opcoes.aPagar) continue
    if (vencimento.situacao !== 'EM_ABERTO' || vencimento.vencimento < hoje) {
      continue
    }
    if (!primeiros.has(vencimento.contaId)) {
      primeiros.set(vencimento.contaId, vencimento)
    }
  }
  return [...primeiros.values()].map((vencimento) => {
    const receita = vencimento.categoria.tipo === 'RECEITA'
    const parcela =
      vencimento.repeticao === 'PARCELADA'
        ? `Parcela ${vencimento.parcela} de ${vencimento.parcelas}`
        : null
    return {
      contaId: vencimento.contaId,
      receita,
      titulo:
        `${receita ? 'Receber' : 'Pagar'} ${vencimento.descricao}` +
        (opcoes.valorNoTitulo ? ` · ${formatarMoeda(vencimento.valor)}` : ''),
      quando: [
        'Dia inteiro',
        formatoCurto.format(dataLocal(vencimento.vencimento)),
        repeticao(vencimento),
      ]
        .filter(Boolean)
        .join(' · '),
      detalhes: [
        opcoes.detalhes && vencimento.categoria.nome,
        opcoes.detalhes && parcela,
        'aviso 1 dia antes, às 9h',
      ]
        .filter(Boolean)
        .join(' · '),
    }
  })
}
