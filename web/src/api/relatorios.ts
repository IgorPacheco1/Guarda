import type { Mes } from '../formatacao/datas.ts'
import { baixarArquivo, type ArquivoBaixado } from './cliente.ts'

/** O PDF do mês (#270, ADR-0037): resumo, categorias e lançamentos. */
export function baixarPdfDoMes(mes: Mes): Promise<ArquivoBaixado> {
  return baixarArquivo('/relatorios/mes', { mes })
}
