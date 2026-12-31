import type { OpcoesDoCalendario } from '../api/contas.ts'
import type { Vencimento } from '../api/tipos.ts'
import { dataLocal } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import type { LembreteDoCartao } from './faturasNasContas.ts'

/**
 * A prévia de "Adicionar ao calendário" (#310): como as contas vão aparecer no calendário do
 * aparelho, montada no app com as mesmas regras do `.ics` do servidor (#304): cada conta entra
 * uma vez, a partir do próximo vencimento em aberto de hoje em diante.
 */
export type EventoDaPrevia = {
  /** O dia do evento, para a ordem. */
  dia: string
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
  const { parcela, parcelas } = vencimento
  if (parcela && parcelas) {
    const faltam = parcelas - parcela + 1
    if (faltam > 1) return `repete por ${faltam} meses`
    return vencimento.repeticao === 'PARCELADA'
      ? 'última parcela'
      : 'último mês'
  }
  switch (vencimento.repeticao) {
    case 'MENSAL':
      return 'repete todo mês'
    case 'ANUAL':
      return 'repete todo ano'
    default:
      return null
  }
}

/**
 * Os eventos que vão para o calendário, um por conta e um por cartão (#409), do mais próximo para o mais
 * distante. O da fatura nunca tem o valor: ele muda todo mês, e o calendário não se atualiza sozinho.
 */
export function eventosDoCalendario(
  vencimentos: Vencimento[],
  opcoes: OpcoesDoCalendario,
  hoje: string,
  cartoes: LembreteDoCartao[] = [],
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
  const dasContas = [...primeiros.values()].map((vencimento) => {
    const receita = vencimento.categoria.tipo === 'RECEITA'
    const posicao = vencimento.parcelas
      ? `${vencimento.repeticao === 'PARCELADA' ? 'Parcela' : 'Mês'} ${vencimento.parcela} de ${vencimento.parcelas}`
      : null
    return {
      dia: vencimento.vencimento,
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
        opcoes.detalhes && posicao,
        'aviso 1 dia antes, às 9h',
      ]
        .filter(Boolean)
        .join(' · '),
    }
  })
  if (!opcoes.aPagar) return dasContas
  const dosCartoes = cartoes.map(({ cartaoId, apelido, vencimento }) => ({
    dia: vencimento,
    contaId: `cartao-${cartaoId}`,
    receita: false,
    titulo: `Pagar fatura ${apelido}`,
    quando: `Dia inteiro · ${formatoCurto.format(dataLocal(vencimento))} · repete todo mês`,
    detalhes: [
      opcoes.detalhes && 'Cartão de crédito',
      'aviso 1 dia antes, às 9h',
    ]
      .filter(Boolean)
      .join(' · '),
  }))
  return [...dasContas, ...dosCartoes].sort((a, b) =>
    a.dia.localeCompare(b.dia),
  )
}
