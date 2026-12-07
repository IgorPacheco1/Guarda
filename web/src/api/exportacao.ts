import { baixarArquivo, type ArquivoBaixado } from './cliente.ts'

/** Todos os dados de quem está logado, num `.zip` com CSV (#268, ADR-0036). */
export function baixarMeusDados(): Promise<ArquivoBaixado> {
  return baixarArquivo('/eu/exportacao')
}
