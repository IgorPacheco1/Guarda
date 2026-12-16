import { useSyncExternalStore } from 'react'
import type { InfoDaCopia } from '../fila/banco.ts'

/**
 * Se o app está mostrando dados da cópia do aparelho, e de quando ela é (#336, ADR-0041). Quem
 * marca são as consultas com cópia (`comCopia.ts`): um pedido sem resposta liga, um com resposta
 * desliga. As telas leem com `useSemInternet` para mostrar a faixa "Sem internet · dados de…".
 */
export type EstadoOffline =
  { semInternet: false } | { semInternet: true; info: InfoDaCopia }

const COM_INTERNET: EstadoOffline = { semInternet: false }

let estado: EstadoOffline = COM_INTERNET
const ouvintes = new Set<() => void>()

function avisar(novo: EstadoOffline): void {
  estado = novo
  for (const ouvinte of ouvintes) ouvinte()
}

export function marcarSemInternet(info: InfoDaCopia): void {
  if (estado.semInternet && estado.info.geradaEm === info.geradaEm) return
  avisar({ semInternet: true, info })
}

export function marcarComInternet(): void {
  if (estado.semInternet) avisar(COM_INTERNET)
}

export function lerEstadoOffline(): EstadoOffline {
  return estado
}

function inscrever(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte)
  return () => ouvintes.delete(ouvinte)
}

/** O estado para a tela: muda sozinho quando uma consulta usa a cópia ou volta a ter resposta. */
export function useSemInternet(): EstadoOffline {
  return useSyncExternalStore(inscrever, lerEstadoOffline, lerEstadoOffline)
}
