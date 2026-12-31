import type {
  Cartao,
  Fatura,
  ResumoDaFatura,
  SituacaoDaFatura,
} from '../api/tipos.ts'
import { formatarData, type Mes } from '../formatacao/datas.ts'

/** "05/01": as faturas são sempre de agora, então o dia e o mês bastam. */
export function diaEMes(data: string): string {
  return formatarData(data).slice(0, 5)
}

/** "Fechada, vence 05/01", "Atrasada, venceu 05/12", "Aberta, fecha 10/01 e vence 17/01". */
export function textoDaFatura(fatura: ResumoDaFatura, hoje: string): string {
  const vencimento = diaEMes(fatura.vencimento)
  switch (fatura.situacao) {
    case 'ATRASADA':
      return `Atrasada, venceu ${vencimento}`
    case 'FECHADA':
      return fatura.vencimento === hoje
        ? 'Fechada, vence hoje'
        : `Fechada, vence ${vencimento}`
    case 'PAGA':
      return `Paga, vence ${vencimento}`
    case 'FUTURA':
      return `Futura, vence ${vencimento}`
    default:
      return `Aberta, fecha ${diaEMes(fatura.fechamento)} e vence ${vencimento}`
  }
}

const emAberto = (fatura: ResumoDaFatura | null): fatura is ResumoDaFatura =>
  fatura !== null && fatura.situacao !== 'PAGA' && fatura.total > 0

const centavos = (valor: number) => Math.round(valor * 100)

/**
 * Quanto vence no mês, somando os cartões: o mês mais próximo (de `mesDeHoje` em diante) que tem uma
 * fatura para pagar.
 *
 * A lista só traz duas faturas de cada cartão, a que falta pagar e a aberta. Se um cartão ainda deve
 * mais do que essas duas, a fatura dele naquele mês pode ser outra, que a tela não conhece. Nesse
 * caso devolve `null`: é melhor não mostrar um total do que mostrar um errado.
 */
export function totalQueVence(
  cartoes: Cartao[],
  mesDeHoje: Mes,
): { mes: Mes; total: number } | null {
  const conhecidas = cartoes.map((cartao) =>
    [cartao.faturaAPagar, cartao.faturaAberta].filter(emAberto),
  )
  const mes = conhecidas
    .flat()
    .map((fatura) => fatura.mes)
    .filter((daFatura) => daFatura >= mesDeHoje)
    .sort()[0]
  if (!mes) return null

  const faltaAlguma = cartoes.some((cartao, i) => {
    const temADoMes =
      cartao.faturaAPagar?.mes === mes || cartao.faturaAberta.mes === mes
    const soma = conhecidas[i].reduce(
      (total, f) => total + centavos(f.total),
      0,
    )
    return !temADoMes && centavos(cartao.limiteUsado) > soma
  })
  if (faltaAlguma) return null

  const total = conhecidas
    .flat()
    .filter((fatura) => fatura.mes === mes)
    .reduce((soma, fatura) => soma + centavos(fatura.total), 0)
  return { mes, total: total / 100 }
}

export const NOME_DA_SITUACAO: Record<SituacaoDaFatura, string> = {
  FUTURA: 'Futura',
  ABERTA: 'Aberta',
  FECHADA: 'Fechada',
  ATRASADA: 'Atrasada',
  PAGA: 'Paga',
}

/** "Fechou 28/12, vence 05/01": o verbo acompanha o dia de hoje. */
export function datasDaFatura(
  fatura: Pick<Fatura, 'fechamento' | 'vencimento'>,
  hoje: string,
): string {
  // No dia do fechamento ela já não recebe compras.
  const fecha = fatura.fechamento <= hoje ? 'Fechou' : 'Fecha'
  const vence = fatura.vencimento < hoje ? 'venceu' : 'vence'
  return `${fecha} ${diaEMes(fatura.fechamento)}, ${vence} ${diaEMes(fatura.vencimento)}`
}

/** O que a situação quer dizer, em uma frase, sempre lembrando que pagar não muda o saldo. */
export function explicarFatura(fatura: Fatura): string {
  switch (fatura.situacao) {
    case 'PAGA':
      return `Paga em ${formatarData(fatura.pagaEm ?? fatura.vencimento)}. Nada mudou no seu saldo, porque as compras já tinham contado.`
    case 'ABERTA':
      return 'Ainda pode receber compras até o dia do fechamento.'
    case 'FUTURA':
      return 'Por enquanto, só o que já está parcelado.'
    default:
      return fatura.compras.length > 0
        ? 'Pagar só marca a fatura. As compras já contaram como gasto.'
        : 'Nada para pagar nesta fatura.'
  }
}
