import type { Meta } from '../api/tipos.ts'
import { formatarMes, type Mes } from '../formatacao/datas.ts'

type DadosDaMeta = Pick<
  Meta,
  'id' | 'nome' | 'valor' | 'icone' | 'cor' | 'prazo' | 'arquivada'
>

const emCentavos = (valor: number) => Math.round(valor * 100)

/** Quantos meses de `de` até `ate`, contando os dois: de janeiro a julho, 7. */
function mesesAte(de: Mes, ate: Mes): number {
  const numero = (mes: Mes) => {
    const [ano, doAno] = mes.split('-').map(Number)
    return ano * 12 + doAno
  }
  return numero(ate) - numero(de) + 1
}

/**
 * Quanto guardar por mês para juntar o que falta até o prazo, contando o mês atual e arredondando para
 * cima (ADR-0047). `null` sem prazo, com ele vencido ou se não falta nada.
 */
export function guardarPorMes(
  falta: number,
  prazo: Mes | null,
  mesDeHoje: Mes,
): number | null {
  if (prazo === null || prazo < mesDeHoje || falta <= 0) return null
  return Math.ceil(emCentavos(falta) / mesesAte(mesDeHoje, prazo)) / 100
}

/**
 * A meta com as contas que a API faz (`SituacaoDaMeta`), para quando ela não está: na demonstração. Em
 * centavos inteiros, e com a porcentagem sempre para baixo.
 */
export function montarMeta(
  meta: DadosDaMeta,
  guardado: number,
  mesDeHoje: Mes,
): Meta {
  const valor = emCentavos(meta.valor)
  const total = emCentavos(guardado)
  const falta = Math.max(valor - total, 0) / 100
  return {
    ...meta,
    guardado,
    falta,
    percentual: Math.floor((total * 1000) / valor) / 10,
    alcancada: total >= valor,
    porMes: guardarPorMes(falta, meta.prazo, mesDeHoje),
  }
}

/** "julho", ou "julho de 2028" se for de outro ano. */
export function nomeDoPrazo(prazo: Mes, mesDeHoje: Mes): string {
  const nome = formatarMes(prazo).toLowerCase()
  return prazo.slice(0, 4) === mesDeHoje.slice(0, 4) ? nome.split(' ')[0] : nome
}
