/**
 * O script do Cloudflare Turnstile (#366, ADR-0044). É o único código de fora que o app carrega, e só
 * nas telas que mandam e-mail para um endereço digitado (criar conta e esqueci a senha).
 *
 * https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
 */
const ENDERECO =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

/** Só as opções que o app usa. */
export type OpcoesDoWidget = {
  sitekey: string
  action: string
  theme: 'light' | 'dark'
  language: string
  size: 'flexible' | 'compact'
  appearance: 'interaction-only'
  'response-field': false
  callback: (prova: string) => void
  'error-callback': () => boolean
  'expired-callback': () => void
  'before-interactive-callback': () => void
}

export type Turnstile = {
  render: (lugar: HTMLElement, opcoes: OpcoesDoWidget) => string
  reset: (id: string) => void
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

let carregando: Promise<Turnstile> | undefined

/** Carrega o script uma vez. Se falhar (sem internet, bloqueador), a próxima chamada tenta de novo. */
export function carregarTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  carregando ??= new Promise<Turnstile>((resolver, recusar) => {
    const script = document.createElement('script')
    const falhar = () => {
      script.remove()
      carregando = undefined
      recusar(new Error('O script do Turnstile não carregou.'))
    }
    script.src = ENDERECO
    script.async = true
    script.onload = () =>
      window.turnstile ? resolver(window.turnstile) : falhar()
    script.onerror = falhar
    document.head.append(script)
  })
  return carregando
}
