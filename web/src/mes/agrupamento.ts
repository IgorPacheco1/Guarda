import type { Transacao } from '../api/tipos.ts'
import type { LancamentoPendente } from './pendentes.ts'

export type DiaDaLista = {
  data: string
  transacoes: Transacao[]
  /** Os aguardando envio daquele dia (#337), que aparecem antes dos já confirmados. */
  pendentes: LancamentoPendente[]
}

/**
 * Junta as transações do mesmo dia, mantendo a ordem em que a API mandou (da mais recente
 * para a mais antiga). Assim a lista mostra um título por dia e, embaixo, os lançamentos dele.
 *
 * Os lançamentos aguardando envio (#337) entram no dia deles, antes dos confirmados; um dia que
 * só tem pendentes também aparece, no lugar certo da ordem.
 */
export function agruparPorDia(
  transacoes: Transacao[],
  pendentes: LancamentoPendente[] = [],
): DiaDaLista[] {
  const dias: DiaDaLista[] = []
  for (const transacao of transacoes) {
    const ultimo = dias.at(-1)
    if (ultimo && ultimo.data === transacao.data) {
      ultimo.transacoes.push(transacao)
    } else {
      dias.push({
        data: transacao.data,
        transacoes: [transacao],
        pendentes: [],
      })
    }
  }
  for (const pendente of pendentes) {
    const dia = dias.find(({ data }) => data === pendente.data)
    if (dia) {
      dia.pendentes.push(pendente)
    } else {
      dias.push({ data: pendente.data, transacoes: [], pendentes: [pendente] })
    }
  }
  // Os dias só de pendentes entraram no fim: volta tudo para a ordem do mais recente.
  return dias.sort((a, b) => b.data.localeCompare(a.data))
}
