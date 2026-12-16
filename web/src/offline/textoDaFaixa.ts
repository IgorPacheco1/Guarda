import { hoje, ontem } from '../formatacao/datas.ts'

const formatoDaHora = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
})
const formatoDoDia = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
})

/** "dados de hoje, 13:50", "dados de ontem, 21:10" ou "dados de 08/12, 09:00". */
export function textoDaFaixa(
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
  return `Sem internet · dados de ${quando}, ${formatoDaHora.format(momento)}`
}
