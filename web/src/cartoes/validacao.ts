/** O que o formulário do cartão tem preenchido (#406). Os números ficam como texto. */
export type DadosDoCartao = {
  apelido: string
  diaFechamento: string
  diaVencimento: string
}

/** Erros por campo, com os mesmos nomes e mensagens que a API usa. */
export type ErrosDoCartao = Partial<
  Record<
    'apelido' | 'cor' | 'diaFechamento' | 'diaVencimento' | 'limite',
    string
  >
>

export const TAMANHO_MAXIMO_DO_APELIDO = 50

/** Um número de cartão tem de 13 a 19 dígitos. */
const DIGITOS_DE_UM_NUMERO_DE_CARTAO = 13

/** "28" vira 28; vazio ou fora de 1 a 31 vira `null`. */
export function diaValido(texto: string): number | null {
  const dia = /^\d{1,2}$/.test(texto) ? Number(texto) : 0
  return dia >= 1 && dia <= 31 ? dia : null
}

function erroDoDia(texto: string, qual: string): string | undefined {
  if (!texto) return `O dia do ${qual} é obrigatório.`
  return diaValido(texto) === null
    ? `O dia do ${qual} deve ser de 1 a 31.`
    : undefined
}

/**
 * Confere no aparelho as mesmas regras da API. Assim, um número de cartão digitado no apelido nem
 * chega a sair do aparelho.
 */
export function validarCartao(dados: DadosDoCartao): ErrosDoCartao {
  const erros: ErrosDoCartao = {}
  if (!dados.apelido.trim()) {
    erros.apelido = 'O apelido é obrigatório.'
  } else if (
    dados.apelido.replace(/\D/g, '').length >= DIGITOS_DE_UM_NUMERO_DE_CARTAO
  ) {
    erros.apelido =
      'Isso parece o número do cartão. Por segurança, o Guardá não guarda esse número: use só um apelido.'
  }
  const fechamento = erroDoDia(dados.diaFechamento, 'fechamento')
  if (fechamento) erros.diaFechamento = fechamento
  const vencimento = erroDoDia(dados.diaVencimento, 'vencimento')
  if (vencimento) erros.diaVencimento = vencimento
  return erros
}
