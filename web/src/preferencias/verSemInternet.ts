/**
 * "Ver sem internet" (#335, ADR-0041): se o app guarda a cópia dos últimos 12 meses neste
 * aparelho. Vem ligado; desligar serve para um computador que não é seu.
 *
 * É uma preferência **do aparelho**, e não da pessoa: por isso não é apagada ao sair
 * (`apagarPreferencias`). Num computador compartilhado, quem desligou não quer que a próxima
 * pessoa a entrar deixe a cópia guardada sem perceber.
 */
export const CHAVE_VER_SEM_INTERNET = 'guarda:ver-sem-internet'

export function lerVerSemInternet(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_VER_SEM_INTERNET) !== 'nao'
  } catch {
    return true
  }
}

export function salvarVerSemInternet(ligado: boolean): void {
  try {
    if (ligado) {
      window.localStorage.removeItem(CHAVE_VER_SEM_INTERNET)
    } else {
      window.localStorage.setItem(CHAVE_VER_SEM_INTERNET, 'nao')
    }
  } catch {
    // Sem localStorage: vale até fechar o app.
  }
}
