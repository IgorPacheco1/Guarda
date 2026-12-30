import type { Periodo, Repeticao, Vencimento } from '../api/tipos.ts'
import {
  dataLocal,
  formatarData,
  mesVizinho,
  paraTextoDaApi,
  periodoDoMes,
  somarAnos,
} from '../formatacao/datas.ts'

/**
 * As regras de data das contas no app (#305), as mesmas da API (CalendarioDeVencimentos, ADR-0039):
 * cada vencimento sai do **primeiro**, e o dia que não existe no mês cai no último dia (31/01 →
 * 28/02 → 31/03). Também monta a tela Contas a partir dos vencimentos que a API devolve.
 */

function doisDigitos(numero: number): string {
  return String(numero).padStart(2, '0')
}

function diasNoMes(ano: number, mes: number): number {
  return new Date(ano, mes, 0).getDate()
}

/** Soma meses como o Java (LocalDate.plusMonths): 31/01 + 1 mês = 28/02 (ou 29/02). */
export function somarMeses(data: string, meses: number): string {
  const [ano, mes, dia] = data.split('-').map(Number)
  const total = ano * 12 + (mes - 1) + meses
  const novoAno = Math.floor(total / 12)
  const novoMes = (total % 12) + 1
  const novoDia = Math.min(dia, diasNoMes(novoAno, novoMes))
  return `${novoAno}-${doisDigitos(novoMes)}-${doisDigitos(novoDia)}`
}

export function somarDias(data: string, dias: number): string {
  const local = dataLocal(data)
  return paraTextoDaApi(
    new Date(local.getFullYear(), local.getMonth(), local.getDate() + dias),
  )
}

/** O último vencimento de uma conta que tem um total: o primeiro mais `total - 1` meses. */
export function ultimoVencimento(primeiro: string, total: number): string {
  return somarMeses(primeiro, total - 1)
}

/** A regra de uma conta: o que basta para calcular os vencimentos. */
export type Regra = {
  primeiroVencimento: string
  repeticao: Repeticao
  parcelas: number | null
  meses: number | null
}

/** Quantos vencimentos a conta tem ao todo; `null` nas que não têm um total (#400). */
export function totalDeVencimentos({
  repeticao,
  parcelas,
  meses,
}: Omit<Regra, 'primeiroVencimento'>): number | null {
  return repeticao === 'PARCELADA' ? parcelas : meses
}

/**
 * Os vencimentos da regra entre `de` e `ate` (as duas pontas incluídas), em ordem. `parcela` é a
 * posição, só na conta que tem fim. Usada pela demonstração, que responde como a API.
 */
export function vencimentosDaRegra(
  regra: Regra,
  de: string,
  ate: string,
): { data: string; parcela: number | null }[] {
  const { primeiroVencimento, repeticao } = regra
  const vencimentos: { data: string; parcela: number | null }[] = []
  if (ate < de || ate < primeiroVencimento) return vencimentos
  if (repeticao === 'NAO_REPETE') {
    if (primeiroVencimento >= de) {
      vencimentos.push({ data: primeiroVencimento, parcela: null })
    }
    return vencimentos
  }
  const passo = repeticao === 'ANUAL' ? 12 : 1
  const total = totalDeVencimentos(regra)
  for (let n = 0; total === null || n < total; n++) {
    const data = somarMeses(primeiroVencimento, n * passo)
    if (data > ate) break
    if (data >= de) {
      vencimentos.push({
        data,
        parcela: total === null ? null : n + 1,
      })
    }
  }
  return vencimentos
}

/** "Todo mês", "Todo mês, 3 de 12" (com fim, #400), "Todo ano", "Parcela 3 de 10"; `null` na conta que não repete. */
export function textoDaRepeticao(
  vencimento: Pick<Vencimento, 'repeticao' | 'parcela' | 'parcelas'>,
): string | null {
  switch (vencimento.repeticao) {
    case 'MENSAL':
      // A cópia do aparelho de antes da #400 não tem o total: fica só "Todo mês".
      return vencimento.parcelas
        ? `Todo mês, ${vencimento.parcela} de ${vencimento.parcelas}`
        : 'Todo mês'
    case 'ANUAL':
      return 'Todo ano'
    case 'PARCELADA':
      return `Parcela ${vencimento.parcela} de ${vencimento.parcelas}`
    default:
      return null
  }
}

/** "Hoje", "Amanhã", "20/12" ou, em outro ano, "15/01/2027". */
export function textoDoDia(data: string, hoje: string): string {
  if (data === hoje) return 'Hoje'
  if (data === somarDias(hoje, 1)) return 'Amanhã'
  const completa = formatarData(data)
  return data.slice(0, 4) === hoje.slice(0, 4) ? completa.slice(0, 5) : completa
}

/**
 * O período que a tela Contas pede à API: do começo do mês passado (para "Concluídas" mostrar o
 * que foi pago há pouco) até daqui a 1 ano (para a conta anual aparecer). As atrasadas mais antigas
 * vêm assim mesmo: a API manda as de até 1 ano atrás.
 */
export function periodoDaTela(hoje: string): Periodo {
  return {
    de: periodoDoMes(mesVizinho(hoje.slice(0, 7), -1)).de,
    ate: somarAnos(hoje, 1),
  }
}

export type ContasEmAberto = {
  atrasadas: Vencimento[]
  estaSemana: Vencimento[]
  maisAdiante: Vencimento[]
}

/**
 * A lista "Em aberto": todas as atrasadas e, de cada conta sem atraso, só o próximo vencimento
 * (uma conta mensal não aparece 12 vezes). "Esta semana" vai de hoje até daqui a 6 dias.
 */
export function contasEmAberto(
  vencimentos: Vencimento[],
  hoje: string,
): ContasEmAberto {
  const emOrdem = [...vencimentos].sort(porVencimento)
  const atrasadas = emOrdem.filter((v) => v.situacao === 'ATRASADA')
  const comAtraso = new Set(atrasadas.map((v) => v.contaId))
  const proximas = new Map<string, Vencimento>()
  for (const vencimento of emOrdem) {
    if (
      vencimento.situacao === 'EM_ABERTO' &&
      !comAtraso.has(vencimento.contaId) &&
      !proximas.has(vencimento.contaId)
    ) {
      proximas.set(vencimento.contaId, vencimento)
    }
  }
  const fimDaSemana = somarDias(hoje, 6)
  const emAberto = [...proximas.values()]
  return {
    atrasadas,
    estaSemana: emAberto.filter((v) => v.vencimento <= fimDaSemana),
    maisAdiante: emAberto.filter((v) => v.vencimento > fimDaSemana),
  }
}

/** A lista "Concluídas": o que foi pago no período, o mais recente primeiro. */
export function contasConcluidas(vencimentos: Vencimento[]): Vencimento[] {
  return vencimentos
    .filter((v) => v.situacao === 'PAGA')
    .sort((a, b) => porVencimento(b, a))
}

/**
 * Quanto falta pagar e receber até `ate` (o fim do mês): todos os vencimentos em aberto ou
 * atrasados até lá, e não só o próximo de cada conta. Somado em centavos, sem erro de arredondamento.
 */
export function totaisAte(
  vencimentos: Vencimento[],
  ate: string,
): { aPagar: number; aReceber: number } {
  let aPagar = 0
  let aReceber = 0
  for (const v of vencimentos) {
    if (v.situacao === 'PAGA' || v.vencimento > ate) continue
    const centavos = Math.round(v.valor * 100)
    if (v.categoria.tipo === 'RECEITA') aReceber += centavos
    else aPagar += centavos
  }
  return { aPagar: aPagar / 100, aReceber: aReceber / 100 }
}

function porVencimento(a: Vencimento, b: Vencimento): number {
  if (a.vencimento !== b.vencimento) return a.vencimento < b.vencimento ? -1 : 1
  return a.descricao.localeCompare(b.descricao, 'pt-BR')
}

/** O próximo vencimento em aberto da mesma conta, depois deste (para a folha dizer quando fica). */
export function proximoEmAberto(
  vencimentos: Vencimento[],
  atual: Vencimento,
): string | null {
  return (
    vencimentos
      .filter(
        (v) =>
          v.contaId === atual.contaId &&
          v.vencimento > atual.vencimento &&
          v.situacao !== 'PAGA',
      )
      .map((v) => v.vencimento)
      .sort()[0] ?? null
  )
}

/** Quantos dias de `de` até `ate` (negativo se `ate` vem antes). */
export function diasEntre(de: string, ate: string): number {
  const [a1, m1, d1] = de.split('-').map(Number)
  const [a2, m2, d2] = ate.split('-').map(Number)
  return Math.round(
    (Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) /
      (24 * 60 * 60 * 1000),
  )
}

/**
 * As contas do cartão do Mês (#308). No mês atual: as atrasadas (de qualquer mês) e as que ainda
 * vencem neste mês, atrasadas primeiro. Nos outros meses: todos os vencimentos daquele mês, pagos
 * ou não, em ordem de data.
 */
export function contasDoMes(
  vencimentos: Vencimento[],
  mes: string,
  hoje: string,
): Vencimento[] {
  const emOrdem = [...vencimentos].sort(porVencimento)
  if (mes !== hoje.slice(0, 7)) {
    return emOrdem.filter((v) => v.vencimento.slice(0, 7) === mes)
  }
  return [
    ...emOrdem.filter((v) => v.situacao === 'ATRASADA'),
    ...emOrdem.filter(
      (v) => v.situacao === 'EM_ABERTO' && v.vencimento.slice(0, 7) === mes,
    ),
  ]
}

/**
 * Como a conta está, em palavras, para o cartão do Mês: "Atrasada há 2 dias", "Vence hoje",
 * "Recebe em 3 dias · 10/12", "Paga em 08/11". `atrasada` liga o ícone de alerta: o aviso não
 * depende só da cor.
 */
export function situacaoEmTexto(
  vencimento: Vencimento,
  hoje: string,
): { texto: string; atrasada: boolean } {
  const receita = vencimento.categoria.tipo === 'RECEITA'
  if (vencimento.situacao === 'ATRASADA') {
    const dias = diasEntre(vencimento.vencimento, hoje)
    return {
      texto: dias === 1 ? 'Atrasada desde ontem' : `Atrasada há ${dias} dias`,
      atrasada: true,
    }
  }
  if (vencimento.situacao === 'PAGA' && vencimento.pagamento) {
    const dia = formatarData(vencimento.pagamento.data).slice(0, 5)
    return {
      texto: `${receita ? 'Recebida' : 'Paga'} em ${dia}`,
      atrasada: false,
    }
  }
  const verbo = receita ? 'Recebe' : 'Vence'
  const dias = diasEntre(hoje, vencimento.vencimento)
  const dia = textoDoDia(vencimento.vencimento, hoje)
  if (dias === 0) return { texto: `${verbo} hoje`, atrasada: false }
  if (dias === 1) return { texto: `${verbo} amanhã`, atrasada: false }
  if (dias <= 7) {
    return { texto: `${verbo} em ${dias} dias · ${dia}`, atrasada: false }
  }
  return { texto: `${verbo} em ${dia}`, atrasada: false }
}
