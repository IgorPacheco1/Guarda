import type {
  Categoria,
  LancamentoImportado,
  LinhaDaPrevia,
  PreviaDaImportacao,
} from '../api/tipos.ts'
import { formatarData, type Mes } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'

/** Um lançamento na revisão (#278): a linha da prévia, se vai ser salvo e com que categoria. */
export type ItemDaRevisao = {
  /** A posição no extrato: a linha não tem id próprio (o `idExterno` pode faltar). */
  chave: number
  linha: LinhaDaPrevia
  marcado: boolean
  categoria: Categoria
}

/** Os filtros da revisão: todos, só os novos, ou os que pedem atenção (possíveis duplicados). */
export type FiltroDaRevisao = 'todos' | 'novos' | 'revisar'

/**
 * Os itens no começo da revisão: os novos já marcados, e também os que só vão mudar para o cartão (#410),
 * porque eles não criam nada; os possíveis duplicados desmarcados, com
 * o motivo na tela (decisão 6b do M8), para a pessoa marcar só se quiser.
 */
export function itensDaPrevia(previa: PreviaDaImportacao): ItemDaRevisao[] {
  return previa.lancamentos.map((linha, chave) => ({
    chave,
    linha,
    marcado: linha.situacao === 'NOVO' || linha.situacao === 'FORA_DO_CARTAO',
    categoria: linha.categoriaSugerida,
  }))
}

export function precisaRevisar(item: ItemDaRevisao): boolean {
  return item.linha.situacao !== 'NOVO'
}

export function filtrar(
  itens: ItemDaRevisao[],
  filtro: FiltroDaRevisao,
): ItemDaRevisao[] {
  if (filtro === 'todos') return itens
  return itens.filter((item) =>
    filtro === 'revisar' ? precisaRevisar(item) : !precisaRevisar(item),
  )
}

/** "IFOOD  *Restaurante " e "ifood *restaurante" são a mesma descrição. */
export function descricaoNormalizada(descricao: string | undefined): string {
  return (descricao ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/**
 * Os outros itens que receberiam a mesma categoria: mesma descrição e mesmo tipo (uma categoria
 * de despesa não serve para uma receita). Sem descrição, nenhum.
 */
export function iguais(
  itens: ItemDaRevisao[],
  item: ItemDaRevisao,
): ItemDaRevisao[] {
  const descricao = descricaoNormalizada(item.linha.descricao)
  if (!descricao) return []
  return itens.filter(
    (outro) =>
      outro.chave !== item.chave &&
      outro.linha.tipo === item.linha.tipo &&
      descricaoNormalizada(outro.linha.descricao) === descricao,
  )
}

/** Troca a categoria do item e, se `nosIguais`, dos outros com a mesma descrição. */
export function trocarCategoria(
  itens: ItemDaRevisao[],
  chave: number,
  categoria: Categoria,
  nosIguais: boolean,
): ItemDaRevisao[] {
  const item = itens.find((i) => i.chave === chave)
  if (!item) return itens
  const chaves = new Set([chave])
  if (nosIguais) iguais(itens, item).forEach((outro) => chaves.add(outro.chave))
  return itens.map((i) => (chaves.has(i.chave) ? { ...i, categoria } : i))
}

export function marcar(
  itens: ItemDaRevisao[],
  chave: number,
  marcado: boolean,
): ItemDaRevisao[] {
  return itens.map((i) => (i.chave === chave ? { ...i, marcado } : i))
}

/** O que vai para `POST /importacoes`: só os marcados, com a categoria escolhida. */
export function paraSalvar(itens: ItemDaRevisao[]): LancamentoImportado[] {
  return itens
    .filter((item) => item.marcado)
    .map(({ linha, categoria }) => ({
      valor: linha.valor,
      data: linha.data,
      descricao: linha.descricao,
      categoriaId: categoria.id,
      idExterno: linha.idExterno,
      parcela: linha.parcela,
      totalDeParcelas: linha.totalDeParcelas,
      // Já existe fora do cartão: vai para ele, em vez de criar outro (#410).
      lancamentoId:
        linha.situacao === 'FORA_DO_CARTAO' ? linha.parecido?.id : undefined,
    }))
}

/** O mês do lançamento mais recente salvo: é onde "Ver no Mês" abre. */
export function mesMaisRecente(lancamentos: LancamentoImportado[]): Mes {
  const maisRecente = lancamentos.reduce(
    (atual, l) => (l.data > atual ? l.data : atual),
    '',
  )
  return maisRecente.slice(0, 7) as Mes
}

/** Por que um possível duplicado chegou desmarcado (decisão 6b do M8), ou o que muda ao salvar (#410). */
export function motivoDaRevisao(item: ItemDaRevisao): string | undefined {
  const { situacao, parecido, tipo } = item.linha
  if (situacao === 'FORA_DO_CARTAO') {
    return 'Já está no app, fora do cartão. Ao salvar, ele passa para o cartão, sem contar duas vezes.'
  }
  if (situacao === 'PAGAMENTO_DA_FATURA') {
    return tipo === 'DESPESA'
      ? 'Pagamento da fatura do cartão. As compras já contam como gasto: se marcar, ele conta de novo.'
      : 'Pagamento da fatura, e não uma compra ou um estorno.'
  }
  if (situacao === 'JA_IMPORTADO') {
    return 'Já importado de outro extrato. Se marcar, ele é ignorado ao salvar.'
  }
  if (situacao === 'TALVEZ_JA_LANCADO' && parecido) {
    const nome = parecido.descricao ?? parecido.categoria
    return `Talvez já lançado: "${nome}", ${formatarData(parecido.data)}, ${formatarMoeda(parecido.valor)}.`
  }
  return undefined
}
