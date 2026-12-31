/**
 * O último cartão usado no Lançar (#407), para a pergunta "Como você pagou?" já começar nele. Guardado no
 * aparelho, só o id. Sem nada guardado, começa em "Dinheiro, Pix ou débito".
 */
export const CHAVE_FORMA_DE_PAGAR = 'guarda:forma-de-pagar'

export function lerFormaDePagar(): string | null {
  try {
    return window.localStorage.getItem(CHAVE_FORMA_DE_PAGAR)
  } catch {
    return null
  }
}

export function salvarFormaDePagar(cartaoId: string | null): void {
  try {
    if (cartaoId) window.localStorage.setItem(CHAVE_FORMA_DE_PAGAR, cartaoId)
    else window.localStorage.removeItem(CHAVE_FORMA_DE_PAGAR)
  } catch {
    // Sem localStorage: a escolha vale só até fechar o app.
  }
}
