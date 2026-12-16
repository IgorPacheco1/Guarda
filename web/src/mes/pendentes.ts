import type { Categoria, CategoriaResumo } from '../api/tipos.ts'
import type { LancamentoNaFila } from '../fila/banco.ts'
import { periodoDoMes, type Mes } from '../formatacao/datas.ts'

/**
 * Um lançamento guardado no aparelho que ainda não chegou ao servidor, como a lista do Mês mostra
 * (#337). Não é uma `Transacao`: não tem página de edição nem entra no saldo.
 */
export type LancamentoPendente = {
  id: string
  data: string
  valor: number
  descricao: string | null
  /** A categoria guardada no aparelho; `undefined` se ela não está na lista guardada. */
  categoria: CategoriaResumo | undefined
}

/**
 * Os lançamentos pendentes da fila que são do mês, do mais recente para o mais antigo (data e,
 * no mesmo dia, o último guardado primeiro). Os recusados ficam de fora: eles têm o aviso
 * próprio, com "Descartar" e "Lançar de novo".
 */
export function pendentesDoMes(
  fila: LancamentoNaFila[],
  mes: Mes,
  categorias: Categoria[],
): LancamentoPendente[] {
  const { de, ate } = periodoDoMes(mes)
  const porId = new Map(
    categorias.map((categoria) => [categoria.id, categoria]),
  )
  return fila
    .filter(
      (lancamento) =>
        lancamento.situacao === 'pendente' &&
        lancamento.corpo.data >= de &&
        lancamento.corpo.data <= ate,
    )
    .sort(
      (a, b) =>
        b.corpo.data.localeCompare(a.corpo.data) || b.guardadoEm - a.guardadoEm,
    )
    .map(({ id, corpo }) => {
      const categoria = porId.get(corpo.categoriaId)
      return {
        id,
        data: corpo.data,
        valor: corpo.valor,
        descricao: corpo.descricao ?? null,
        categoria: categoria && {
          id: categoria.id,
          nome: categoria.nome,
          tipo: categoria.tipo,
          icone: categoria.icone,
          cor: categoria.cor,
        },
      }
    })
}

/** "Sem o lançamento aguardando envio" / "Sem os 2 lançamentos aguardando envio". */
export function textoDosAguardando(quantos: number): string {
  return quantos === 1
    ? 'Sem o lançamento aguardando envio'
    : `Sem os ${quantos} lançamentos aguardando envio`
}
