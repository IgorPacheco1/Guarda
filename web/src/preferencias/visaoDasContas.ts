/**
 * A última visão escolhida na tela Contas, "Lista" ou "Calendário" (#309). Guardada no aparelho,
 * como o tema: abrir as Contas de novo volta na mesma visão.
 */
export const CHAVE_VISAO_DAS_CONTAS = 'guarda:visao-das-contas'

export type VisaoDasContas = 'lista' | 'calendario'

export function lerVisaoDasContas(): VisaoDasContas {
  try {
    return window.localStorage.getItem(CHAVE_VISAO_DAS_CONTAS) === 'calendario'
      ? 'calendario'
      : 'lista'
  } catch {
    return 'lista'
  }
}

export function salvarVisaoDasContas(visao: VisaoDasContas): void {
  try {
    if (visao === 'calendario') {
      window.localStorage.setItem(CHAVE_VISAO_DAS_CONTAS, 'calendario')
    } else {
      window.localStorage.removeItem(CHAVE_VISAO_DAS_CONTAS)
    }
  } catch {
    // Sem localStorage: a escolha vale só até fechar o app.
  }
}
