import type { Repeticao } from '../api/tipos.ts'
import { formatarData, somarAnos } from '../formatacao/datas.ts'

/** O que o formulário da conta tem preenchido (#305). */
export type DadosDaConta = {
  descricao: string
  /** Valor em centavos, só dígitos ("9990" = R$ 99,90), como no Lançar. */
  digitos: string
  categoriaId: string | null
  primeiroVencimento: string
  repeticao: Repeticao
  /** O texto do campo "Em quantas vezes?" (só vale na parcelada). */
  parcelas: string
  /** O texto do campo "Por quantos meses?" (#400); `null` na conta sem data para acabar. */
  meses: string | null
}

/** Erros por campo, com os mesmos nomes de campo e mensagens que a API usa. */
export type ErrosDaConta = Partial<
  Record<
    | 'descricao'
    | 'valor'
    | 'categoriaId'
    | 'primeiroVencimento'
    | 'parcelas'
    | 'meses',
    string
  >
>

export const TAMANHO_MAXIMO_DA_DESCRICAO = 255
export const PARCELAS_MINIMAS = 2
export const PARCELAS_MAXIMAS = 120
export const MESES_MINIMOS = 2
export const MESES_MAXIMOS = 120

/** O primeiro vencimento vai de 1 ano atrás a 2 anos à frente, como na API. */
export function limitesDoVencimento(hoje: string): {
  minimo: string
  maximo: string
} {
  return { minimo: somarAnos(hoje, -1), maximo: somarAnos(hoje, 2) }
}

/** "10" vira 10; vazio ou não número vira `null`. */
export function numeroDeParcelas(texto: string): number | null {
  return /^\d+$/.test(texto.trim()) ? Number(texto.trim()) : null
}

/** O texto de "Por quantos meses?" em número, ou `null` se não está entre 2 e 120. */
export function mesesValidos(texto: string): number | null {
  const meses = numeroDeParcelas(texto)
  return meses !== null && meses >= MESES_MINIMOS && meses <= MESES_MAXIMOS
    ? meses
    : null
}

/**
 * Confere no aparelho as mesmas regras da API, para avisar antes de enviar. A API continua sendo
 * quem decide: se ela recusar algo, a mensagem dela aparece no campo.
 *
 * @param vencimentoSalvo na edição, o vencimento que já estava salvo: a API só confere o limite
 *   de datas se ele mudar (uma conta antiga continua podendo ser editada)
 */
export function validarConta(
  dados: DadosDaConta,
  hoje: string,
  vencimentoSalvo?: string,
): ErrosDaConta {
  const erros: ErrosDaConta = {}
  if (!dados.descricao.trim()) {
    erros.descricao = 'A descrição é obrigatória.'
  } else if (dados.descricao.length > TAMANHO_MAXIMO_DA_DESCRICAO) {
    erros.descricao = 'A descrição deve ter no máximo 255 caracteres.'
  }
  if (!dados.digitos || Number(dados.digitos) === 0) {
    erros.valor = 'O valor deve ser maior que zero.'
  }
  if (!dados.categoriaId) {
    erros.categoriaId = 'A categoria é obrigatória.'
  }
  const { minimo, maximo } = limitesDoVencimento(hoje)
  if (!dados.primeiroVencimento) {
    erros.primeiroVencimento = 'O vencimento é obrigatório.'
  } else if (
    dados.primeiroVencimento !== vencimentoSalvo &&
    (dados.primeiroVencimento < minimo || dados.primeiroVencimento > maximo)
  ) {
    erros.primeiroVencimento = `O vencimento deve estar entre ${formatarData(minimo)} e ${formatarData(maximo)}.`
  }
  if (dados.repeticao === 'PARCELADA') {
    const parcelas = numeroDeParcelas(dados.parcelas)
    if (
      parcelas === null ||
      parcelas < PARCELAS_MINIMAS ||
      parcelas > PARCELAS_MAXIMAS
    ) {
      erros.parcelas = `Informe em quantas vezes, de ${PARCELAS_MINIMAS} a ${PARCELAS_MAXIMAS}.`
    }
  }
  if (
    dados.repeticao === 'MENSAL' &&
    dados.meses !== null &&
    mesesValidos(dados.meses) === null
  ) {
    erros.meses = `Informe por quantos meses, de ${MESES_MINIMOS} a ${MESES_MAXIMOS}.`
  }
  return erros
}
