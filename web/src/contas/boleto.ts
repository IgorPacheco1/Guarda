/**
 * Leitura do código de um boleto (#306), feita no próprio aparelho: nada vai para o servidor e o
 * código não é salvo. É o substituto simples da consulta de boletos pelo CPF (DDA), descartada no
 * planejamento do M9.
 *
 * Aceita os formatos da FEBRABAN, com ou sem pontos, espaços e traços:
 * - **boleto bancário**: a linha digitável (47 números) ou o código de barras (44 números). Traz o
 *   valor e o vencimento (pelo "fator de vencimento");
 * - **conta de consumo e tributo** (convênio, "arrecadação"): a linha (48 números) ou o código de
 *   barras (44, começando com 8). Traz o valor; o vencimento não tem lugar fixo no código, então
 *   fica para a pessoa preencher.
 *
 * Os dígitos verificadores são todos conferidos: um número trocado ao digitar é apontado, e não
 * vira um valor errado na conta.
 */

export type BoletoLido = {
  tipo: 'BANCARIO' | 'CONVENIO'
  /** O valor em centavos, só dígitos ("15990" = R$ 159,90); `null` se o boleto não traz valor. */
  centavos: string | null
  /** O vencimento (AAAA-MM-DD); `null` se o código não traz. */
  vencimento: string | null
}

export type LeituraDoBoleto =
  | { situacao: 'ok'; boleto: BoletoLido }
  | { situacao: 'invalido'; motivo: string }

/** Só os números do que foi colado ou digitado. */
export function numerosDoCodigo(texto: string): string {
  return texto.replace(/\D/g, '')
}

/** O que pode aparecer num código colado além dos números: pontos, espaços e traços. */
const CARACTERES_ACEITOS = /^[\d\s.-]*$/

/**
 * Lê o código do boleto. `hoje` (AAAA-MM-DD) escolhe entre as duas contagens do fator de
 * vencimento (ver `vencimentoDoFator`).
 */
export function lerBoleto(texto: string, hoje: string): LeituraDoBoleto {
  if (!CARACTERES_ACEITOS.test(texto)) {
    return invalido(
      'O código do boleto só tem números (pode ter pontos e espaços).',
    )
  }
  const numeros = numerosDoCodigo(texto)
  if (numeros.length === 47) return lerLinhaBancaria(numeros, hoje)
  if (numeros.length === 48) return lerLinhaDeConvenio(numeros)
  if (numeros.length === 44) {
    return numeros.startsWith('8')
      ? lerBarrasDeConvenio(numeros)
      : lerBarrasBancario(numeros, hoje)
  }
  return invalido(
    `O código tem ${numeros.length} ${numeros.length === 1 ? 'número' : 'números'}. ` +
      'O de um boleto tem 47, e o de contas de luz, água e tributos, 48.',
  )
}

function invalido(motivo: string): LeituraDoBoleto {
  return { situacao: 'invalido', motivo }
}

const NUMERO_ERRADO = (bloco: number) =>
  `O ${bloco}º bloco do código tem um número errado. Confira e cole ou digite de novo.`
const NAO_CONFERE =
  'Os números do código não conferem. Confira se nenhum número foi trocado.'

/* ------------------------------------------------------------- bancário */

/**
 * Linha digitável: três campos com um dígito verificador cada (módulo 10), o dígito geral e, no
 * fim, o fator de vencimento e o valor. Os campos são o código de barras fora de ordem.
 */
function lerLinhaBancaria(linha: string, hoje: string): LeituraDoBoleto {
  const campos = [linha.slice(0, 10), linha.slice(10, 21), linha.slice(21, 32)]
  for (const [indice, campo] of campos.entries()) {
    if (modulo10(campo.slice(0, -1)) !== Number(campo.at(-1))) {
      return invalido(NUMERO_ERRADO(indice + 1))
    }
  }
  const barras =
    linha.slice(0, 4) +
    linha[32] +
    linha.slice(33, 47) +
    linha.slice(4, 9) +
    linha.slice(10, 20) +
    linha.slice(21, 31)
  return lerBarrasBancario(barras, hoje)
}

/**
 * Código de barras do boleto bancário (44 números): banco (3), moeda (1), dígito geral (1), fator
 * de vencimento (4), valor (10) e o campo livre do banco (25).
 */
function lerBarrasBancario(barras: string, hoje: string): LeituraDoBoleto {
  const semDigito = barras.slice(0, 4) + barras.slice(5)
  if (digitoGeralBancario(semDigito) !== Number(barras[4])) {
    return invalido(NAO_CONFERE)
  }
  const centavos = barras.slice(9, 19).replace(/^0+/, '')
  return {
    situacao: 'ok',
    boleto: {
      tipo: 'BANCARIO',
      centavos: centavos || null,
      vencimento: vencimentoDoFator(Number(barras.slice(5, 9)), hoje),
    },
  }
}

/** Módulo 11 do boleto bancário: pesos de 2 a 9 da direita; 0, 10 e 11 viram 1. */
function digitoGeralBancario(numeros: string): number {
  const resto = somaComPesos(numeros) % 11
  const digito = 11 - resto
  return digito === 0 || digito === 10 || digito === 11 ? 1 : digito
}

/** O primeiro dia da contagem antiga (fator 0) e o da nova (fator 1000, desde 22/02/2025). */
const BASE_ANTIGA = Date.UTC(1997, 9, 7)
const BASE_NOVA = Date.UTC(2025, 1, 22)
const DIA = 24 * 60 * 60 * 1000

/**
 * O vencimento pelo fator (dias desde 07/10/1997). O fator tem só 4 números: em 22/02/2025 ele
 * passou de 9999 e voltou a 1000. Um mesmo fator vale então duas datas, com uns 25 anos de
 * distância; vale a mais perto de hoje. Fator 0000: o boleto não tem vencimento.
 */
export function vencimentoDoFator(fator: number, hoje: string): string | null {
  if (fator === 0) return null
  const [ano, mes, dia] = hoje.split('-').map(Number)
  const agora = Date.UTC(ano, mes - 1, dia)
  const antiga = BASE_ANTIGA + fator * DIA
  const nova = BASE_NOVA + (fator - 1000) * DIA
  const escolhida =
    fator >= 1000 && Math.abs(nova - agora) < Math.abs(antiga - agora)
      ? nova
      : antiga
  return new Date(escolhida).toISOString().slice(0, 10)
}

/* ------------------------------------------------------------- convênio */

/**
 * Linha do convênio: quatro blocos de 11 números, cada um com o seu dígito verificador (módulo
 * 10 ou 11, conforme o 3º número do código).
 */
function lerLinhaDeConvenio(linha: string): LeituraDoBoleto {
  if (linha[0] !== '8') {
    return invalido(
      'O código tem 48 números, mas não é de conta de consumo ou tributo.',
    )
  }
  const blocos = [0, 1, 2, 3].map((n) => linha.slice(n * 12, n * 12 + 12))
  const calcular = calculoDoConvenio(linha[2])
  if (!calcular) return invalido(NAO_CONFERE)
  for (const [indice, bloco] of blocos.entries()) {
    if (calcular(bloco.slice(0, 11)) !== Number(bloco[11])) {
      return invalido(NUMERO_ERRADO(indice + 1))
    }
  }
  return lerBarrasDeConvenio(blocos.map((bloco) => bloco.slice(0, 11)).join(''))
}

/**
 * Código de barras do convênio (44 números): 8 (arrecadação), segmento, identificador do valor,
 * dígito geral, valor (11) e os dados da empresa. Com identificador 6 ou 8, o valor é em reais;
 * com 7 ou 9, é uma "referência" (quantidade, por exemplo), que não serve como valor da conta.
 */
function lerBarrasDeConvenio(barras: string): LeituraDoBoleto {
  const calcular = calculoDoConvenio(barras[2])
  if (!calcular) return invalido(NAO_CONFERE)
  if (calcular(barras.slice(0, 3) + barras.slice(4)) !== Number(barras[3])) {
    return invalido(NAO_CONFERE)
  }
  const emReais = barras[2] === '6' || barras[2] === '8'
  const centavos = barras.slice(4, 15).replace(/^0+/, '')
  return {
    situacao: 'ok',
    boleto: {
      tipo: 'CONVENIO',
      centavos: emReais && centavos ? centavos : null,
      vencimento: null,
    },
  }
}

/** O cálculo do dígito do convênio: 6 e 7, módulo 10; 8 e 9, módulo 11. */
function calculoDoConvenio(identificador: string) {
  if (identificador === '6' || identificador === '7') return modulo10
  if (identificador === '8' || identificador === '9') return modulo11DoConvenio
  return null
}

/* ------------------------------------------------------------- cálculos */

/** Módulo 10: pesos 2 e 1 da direita; somam-se os algarismos de cada produto. */
function modulo10(numeros: string): number {
  let soma = 0
  let peso = 2
  for (let i = numeros.length - 1; i >= 0; i--) {
    const produto = Number(numeros[i]) * peso
    soma += produto > 9 ? produto - 9 : produto
    peso = peso === 2 ? 1 : 2
  }
  return (10 - (soma % 10)) % 10
}

/** Módulo 11 do convênio: pesos de 2 a 9 da direita; resto 0 ou 1 vira 0. */
function modulo11DoConvenio(numeros: string): number {
  const resto = somaComPesos(numeros) % 11
  return resto === 0 || resto === 1 ? 0 : 11 - resto
}

/** Soma de cada número multiplicado por 2, 3, ..., 9, 2, 3... a partir da direita. */
function somaComPesos(numeros: string): number {
  let soma = 0
  let peso = 2
  for (let i = numeros.length - 1; i >= 0; i--) {
    soma += Number(numeros[i]) * peso
    peso = peso === 9 ? 2 : peso + 1
  }
  return soma
}
