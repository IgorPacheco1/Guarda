import { formatarMes, hoje, ontem, type Mes } from '../formatacao/datas.ts'

const formatoDaHora = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
})
const formatoDoDia = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
})

/** "hoje, 13:50", "ontem, 21:10" ou "08/12, 09:00": quando a cópia foi gerada. */
export function quandoFoiGerada(
  geradaEm: string,
  agora: Date = new Date(),
): string {
  const momento = new Date(geradaEm)
  const dia = hoje(momento)
  const quando =
    dia === hoje(agora)
      ? 'hoje'
      : dia === ontem(agora)
        ? 'ontem'
        : formatoDoDia.format(momento)
  return `${quando}, ${formatoDaHora.format(momento)}`
}

/** "Sem internet · dados de hoje, 13:50" (ou de ontem, ou de uma data). */
export function textoDaFaixa(
  geradaEm: string,
  agora: Date = new Date(),
): string {
  return `Sem internet · dados de ${quandoFoiGerada(geradaEm, agora)}`
}

/**
 * Os meses guardados no aparelho, para os avisos: "janeiro a dezembro de 2026", ou
 * "fevereiro de 2025 a janeiro de 2026" quando passa de um ano para o outro.
 */
export function mesesGuardadosEmTexto(meses: Mes[]): string {
  const primeiro = meses[0]
  const ultimo = meses[meses.length - 1]
  const fim = formatarMes(ultimo).toLowerCase()
  const inicio = formatarMes(primeiro).toLowerCase()
  return primeiro.slice(0, 4) === ultimo.slice(0, 4)
    ? `${inicio.split(' ')[0]} a ${fim}`
    : `${inicio} a ${fim}`
}
