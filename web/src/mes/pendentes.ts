import type { Categoria, CategoriaResumo } from '../api/tipos.ts'
import type { LancamentoNaFila } from '../fila/banco.ts'
import { dividirEmParcelas } from '../cartoes/parcelas.ts'
import { somarMeses } from '../contas/vencimentos.ts'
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
  /** Só na compra no cartão (#411): qual parcela é a deste mês. */
  cartao?: {
    apelido: string
    cor: string
    parcela: number
    totalDeParcelas: number
  }
}

type Parcela = {
  item: LancamentoNaFila
  numero: number
  data: string
  valor: number
}

/** Cada parcela no seu mês, como a API vai criar (#411). Fora do cartão, uma só, com o valor inteiro. */
function parcelasDe(item: LancamentoNaFila): Parcela[] {
  const { corpo, compra } = item
  if (!compra)
    return [{ item, numero: 1, data: corpo.data, valor: corpo.valor }]
  const { primeira, outras } = dividirEmParcelas(
    Math.round(corpo.valor * 100),
    compra.parcelas,
  )
  return Array.from({ length: compra.parcelas }, (_, n) => ({
    item,
    numero: n + 1,
    data: somarMeses(corpo.data, n),
    valor: (n === 0 ? primeira : outras) / 100,
  }))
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
    .filter(({ situacao }) => situacao === 'pendente')
    .flatMap(parcelasDe)
    .filter(({ data }) => data >= de && data <= ate)
    .sort(
      (a, b) =>
        b.data.localeCompare(a.data) || b.item.guardadoEm - a.item.guardadoEm,
    )
    .map(({ item: { id, corpo, compra }, numero, data, valor }) => {
      const categoria = porId.get(corpo.categoriaId)
      return {
        // A primeira parcela tem o id da compra, como na API: assim ela não aparece duas vezes ao chegar.
        id: numero === 1 ? id : `${id}:${numero}`,
        data,
        valor,
        descricao: corpo.descricao ?? null,
        categoria: categoria && {
          id: categoria.id,
          nome: categoria.nome,
          tipo: categoria.tipo,
          icone: categoria.icone,
          cor: categoria.cor,
        },
        ...(compra && {
          cartao: {
            apelido: compra.apelido,
            cor: compra.cor,
            parcela: numero,
            totalDeParcelas: compra.parcelas,
          },
        }),
      }
    })
}

/** "Sem o lançamento aguardando envio" / "Sem os 2 lançamentos aguardando envio". */
export function textoDosAguardando(quantos: number): string {
  return quantos === 1
    ? 'Sem o lançamento aguardando envio'
    : `Sem os ${quantos} lançamentos aguardando envio`
}
