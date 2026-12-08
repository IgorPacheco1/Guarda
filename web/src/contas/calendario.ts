import type { Vencimento } from '../api/tipos.ts'
import { dataLocal, periodoDoMes, type Mes } from '../formatacao/datas.ts'

/**
 * A grade do calendário das Contas (#309): os dias do mês, começando no domingo, e o que cada dia
 * tem para marcar.
 */

/**
 * As casas da grade: `null` nos dias antes do dia 1 (para o dia 1 cair no dia da semana certo,
 * começando no domingo) e depois a data de cada dia (AAAA-MM-DD).
 */
export function casasDoMes(mes: Mes): (string | null)[] {
  const { ate } = periodoDoMes(mes)
  const ultimo = Number(ate.slice(8))
  const antes = dataLocal(`${mes}-01`).getDay() // 0 = domingo
  return [
    ...Array<null>(antes).fill(null),
    ...Array.from(
      { length: ultimo },
      (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`,
    ),
  ]
}

/** O que um dia tem: as marcas da grade e o que o leitor de tela ouve. */
export type MarcasDoDia = {
  atrasadas: number
  aPagar: number
  aReceber: number
  pagas: number
  recebidas: number
}

const VAZIO: MarcasDoDia = {
  atrasadas: 0,
  aPagar: 0,
  aReceber: 0,
  pagas: 0,
  recebidas: 0,
}

/** Os vencimentos do mês por dia. As atrasadas de meses anteriores (que a API também manda) ficam de fora. */
export function vencimentosPorDia(
  vencimentos: Vencimento[],
  mes: Mes,
): Map<string, Vencimento[]> {
  const porDia = new Map<string, Vencimento[]>()
  for (const vencimento of vencimentos) {
    if (vencimento.vencimento.slice(0, 7) !== mes) continue
    const doDia = porDia.get(vencimento.vencimento) ?? []
    doDia.push(vencimento)
    porDia.set(vencimento.vencimento, doDia)
  }
  return porDia
}

export function marcasDoDia(vencimentos: Vencimento[] = []): MarcasDoDia {
  const marcas = { ...VAZIO }
  for (const { situacao, categoria } of vencimentos) {
    const receita = categoria.tipo === 'RECEITA'
    if (situacao === 'ATRASADA') marcas.atrasadas++
    else if (situacao === 'PAGA') marcas[receita ? 'recebidas' : 'pagas']++
    else marcas[receita ? 'aReceber' : 'aPagar']++
  }
  return marcas
}

const formatoDoDia = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
})

function contas(quantas: number, adjetivo: string, plural: string): string {
  return quantas === 1 ? `1 conta ${adjetivo}` : `${quantas} contas ${plural}`
}

/**
 * O nome do dia para o leitor de tela: "7 de dezembro, 1 conta a pagar". A grade mostra as marcas
 * com desenhos; aqui elas viram palavras, e o dia diz quantas contas tem.
 */
export function rotuloDoDia(data: string, marcas: MarcasDoDia): string {
  const partes = [
    marcas.atrasadas && contas(marcas.atrasadas, 'atrasada', 'atrasadas'),
    marcas.aPagar && contas(marcas.aPagar, 'a pagar', 'a pagar'),
    marcas.aReceber && contas(marcas.aReceber, 'a receber', 'a receber'),
    marcas.pagas && contas(marcas.pagas, 'paga', 'pagas'),
    marcas.recebidas && contas(marcas.recebidas, 'recebida', 'recebidas'),
  ].filter(Boolean)
  return [formatoDoDia.format(dataLocal(data)), ...partes].join(', ')
}

const formatoDoDiaDaSemana = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
})

/** O título do dia escolhido: "Hoje, segunda, 7 de dezembro" ou "Quinta, 10 de dezembro". */
export function tituloDoDia(data: string, hoje: string): string {
  const local = dataLocal(data)
  const semana = formatoDoDiaDaSemana.format(local).split('-')[0]
  const texto = `${semana}, ${formatoDoDia.format(local)}`
  return data === hoje
    ? `Hoje, ${texto}`
    : texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * Para onde o teclado leva, a partir de `data`: ←/→ um dia, ↑/↓ uma semana, Home e End o começo e o
 * fim da semana (sem sair do mês). Uma seta que sairia do mês não leva a lugar nenhum (`null`).
 */
export function diaPelaTecla(
  data: string,
  tecla: string,
  casas: (string | null)[],
): string | null {
  const indice = casas.indexOf(data)
  const passos: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
  }
  if (tecla in passos) return casas[indice + passos[tecla]] ?? null
  const inicioDaSemana = indice - (indice % 7)
  const daSemana = casas
    .slice(inicioDaSemana, inicioDaSemana + 7)
    .filter((casa): casa is string => casa !== null)
  if (tecla === 'Home') return daSemana[0]
  if (tecla === 'End') return daSemana.at(-1) ?? null
  return null
}
