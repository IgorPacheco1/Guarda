/**
 * Quando a apresentação das funções aparece (#433). Cada passo diz em qual edição entrou, e o aparelho
 * guarda a última edição que a pessoa viu: quem nunca viu recebe todos os passos, e quem já viu recebe
 * só os que entraram depois.
 *
 * Função nova que vale contar: some 1 na `EDICAO_ATUAL` e crie o passo (passos.tsx) com esse número.
 */
export const EDICAO_ATUAL = 1

export const CHAVE_DA_APRESENTACAO = 'guarda:apresentacao'

/** A última edição vista neste aparelho; 0 para quem nunca viu. */
export function lerEdicaoVista(): number {
  try {
    const guardada = Number(window.localStorage.getItem(CHAVE_DA_APRESENTACAO))
    return Number.isInteger(guardada) && guardada > 0 ? guardada : 0
  } catch {
    // Sem localStorage não dá para lembrar: melhor não mostrar do que mostrar toda vez.
    return EDICAO_ATUAL
  }
}

export function salvarEdicaoVista(): void {
  try {
    window.localStorage.setItem(CHAVE_DA_APRESENTACAO, String(EDICAO_ATUAL))
  } catch {
    // Sem localStorage: vale até fechar o app.
  }
}

/** Os passos que entraram depois da edição que a pessoa viu. */
export function passosNovos<T extends { edicao: number }>(
  passos: readonly T[],
  vista: number,
): T[] {
  return passos.filter((passo) => passo.edicao > vista)
}
