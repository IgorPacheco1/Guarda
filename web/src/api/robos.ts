import { requisicao } from './cliente.ts'
import type { Verificacao } from './tipos.ts'

/** Com qual chave desenhar a proteção contra robôs (#366). `chaveDoSite` nula: está desligada. */
export function buscarVerificacao(): Promise<Verificacao> {
  return requisicao('GET', '/auth/verificacao')
}
