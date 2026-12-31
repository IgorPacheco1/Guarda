import type { FaturaDoArquivo } from '../api/importacao.ts'
import type { Cartao, PreviaDaImportacao } from '../api/tipos.ts'
import { faturaDaCompra, type Ciclo } from '../cartoes/ciclo.ts'
import { formatarMes, mesVizinho, type Mes } from '../formatacao/datas.ts'

/** O cartão e a fatura escolhidos para o arquivo (#410); `null` quando ele é o extrato da conta. */
export type Destino = { cartao: Cartao; fatura: Mes }

/** Quantas faturas para trás dá para escolher, para trazer o histórico. */
const FATURAS_PARA_ESCOLHER = 24

/** Da aberta para trás: a fatura que ainda vai abrir não tem arquivo para baixar. */
export function faturasParaImportar(cartao: Cartao): Mes[] {
  return Array.from({ length: FATURAS_PARA_ESCOLHER }, (_, n) =>
    mesVizinho(cartao.faturaAberta.mes, -n),
  )
}

/** A que a pessoa costuma baixar: a que fechou e falta pagar ou, sem nenhuma, a aberta. */
export function faturaSugerida(cartao: Cartao): Mes {
  return cartao.faturaAPagar?.mes ?? cartao.faturaAberta.mes
}

export function naFatura(destino: Destino | null): FaturaDoArquivo | null {
  return destino && { cartaoId: destino.cartao.id, fatura: destino.fatura }
}

/** "Roxinho, fatura de janeiro de 2027". */
export function textoDoDestino({ cartao, fatura }: Destino): string {
  return `${cartao.apelido}, fatura de ${formatarMes(fatura).toLowerCase()}`
}

/**
 * A fatura que as datas do arquivo indicam, se for outra (#410): a da maioria das compras à vista. As
 * parcelas não contam, porque alguns bancos repetem o dia da compra. É só um aviso: quem sabe é a pessoa.
 */
export function outraFaturaPelasDatas(
  previa: PreviaDaImportacao,
  ciclo: Ciclo,
  escolhida: Mes,
): Mes | null {
  const aVista = previa.lancamentos.filter(
    (linha) =>
      linha.situacao !== 'PAGAMENTO_DA_FATURA' &&
      (linha.totalDeParcelas ?? 1) === 1,
  )
  const quantas = new Map<Mes, number>()
  for (const { data } of aVista) {
    const mes = faturaDaCompra(ciclo, data)
    quantas.set(mes, (quantas.get(mes) ?? 0) + 1)
  }
  const [mes, total] = [...quantas].sort((a, b) => b[1] - a[1])[0] ?? []
  return mes && mes !== escolhida && total! > aVista.length / 2 ? mes : null
}
