import { requisicao } from './cliente.ts'
import type { CopiaOffline } from './tipos.ts'

/**
 * A cópia dos últimos 12 meses para usar sem internet (#333, ADR-0041). O servidor limita a 30
 * por hora por pessoa; quem chama é só `src/offline/atualizacao.ts`, que respeita um intervalo.
 */
export function buscarCopiaOffline(): Promise<CopiaOffline> {
  return requisicao('GET', '/eu/copia-offline')
}
