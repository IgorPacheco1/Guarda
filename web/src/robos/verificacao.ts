import { ErroDaApi } from '../api/cliente.ts'
import { buscarVerificacao } from '../api/robos.ts'
import { carregarTurnstile, type Turnstile } from './turnstile.ts'

/** Quanto esperar a prova quando a verificação não pede nada à pessoa. */
const ESPERA_MS = 20_000
/** Largura mínima do widget largo; em telas menores, usa o compacto. */
const LARGURA_DO_WIDGET = 300

function falhaDaVerificacao(): ErroDaApi {
  return new ErroDaApi(
    503,
    'Verificação indisponível',
    'A verificação de segurança não carregou. Confira a internet ou desligue o bloqueador de anúncios e tente de novo.',
  )
}

type Espera = {
  resolver: (prova: string) => void
  recusar: (erro: ErroDaApi) => void
}

/**
 * Uma verificação contra robôs numa tela (#366, ADR-0044). Começa assim que a tela abre, para a prova
 * quase sempre já estar pronta quando a pessoa toca no botão. Cada prova vale uma vez e vence em 5
 * minutos (o próprio Turnstile renova a vencida).
 */
export class Verificacao {
  private readonly lugar: HTMLElement
  private readonly acao: string
  private readonly aoPedirUmToque: (pedindo: boolean) => void
  private preparo: Promise<void> | undefined
  private widget: { turnstile: Turnstile; id: string } | undefined
  private prova: string | undefined
  private gasta = false
  private espera: Espera | undefined
  private relogio: number | undefined
  private encerrada = false

  constructor(
    lugar: HTMLElement,
    acao: string,
    aoPedirUmToque: (pedindo: boolean) => void,
  ) {
    this.lugar = lugar
    this.acao = acao
    this.aoPedirUmToque = aoPedirUmToque
    // Uma falha aqui não aparece: se ainda valer quando a pessoa enviar, `obterProva` mostra.
    this.preparar().catch(() => {})
  }

  /**
   * A prova para mandar com o pedido, ou `undefined` se a verificação estiver desligada. Pode esperar a
   * pessoa resolver o que o Turnstile pedir.
   */
  async obterProva(): Promise<string | undefined> {
    await this.preparar()
    if (!this.widget) return undefined
    if (this.gasta) {
      this.gasta = false
      this.widget.turnstile.reset(this.widget.id)
    }
    const prova = this.prova ?? (await this.esperarProva())
    this.prova = undefined
    this.gasta = true
    return prova
  }

  encerrar(): void {
    this.encerrada = true
    window.clearTimeout(this.relogio)
    this.widget?.turnstile.remove(this.widget.id)
    this.widget = undefined
  }

  private preparar(): Promise<void> {
    this.preparo ??= this.montar().catch((erro: unknown) => {
      this.preparo = undefined
      throw erro instanceof ErroDaApi ? erro : falhaDaVerificacao()
    })
    return this.preparo
  }

  private async montar(): Promise<void> {
    const { chaveDoSite } = await buscarVerificacao()
    if (!chaveDoSite || this.encerrada) return
    const turnstile = await carregarTurnstile()
    if (this.encerrada) return
    const escuro =
      document.documentElement.getAttribute('data-tema') === 'escuro'
    const id = turnstile.render(this.lugar, {
      sitekey: chaveDoSite,
      action: this.acao,
      theme: escuro ? 'dark' : 'light',
      language: 'pt-br',
      size:
        this.lugar.clientWidth >= LARGURA_DO_WIDGET ? 'flexible' : 'compact',
      appearance: 'interaction-only',
      'response-field': false,
      callback: (prova) => this.receber(prova),
      'error-callback': () => {
        this.falhar()
        return true // já tratado: o Turnstile não escreve o erro no console
      },
      'expired-callback': () => {
        this.prova = undefined
      },
      'before-interactive-callback': () => {
        // A pessoa pode demorar o quanto precisar.
        window.clearTimeout(this.relogio)
        this.aoPedirUmToque(true)
      },
    })
    this.widget = { turnstile, id }
  }

  private esperarProva(): Promise<string> {
    return new Promise((resolver, recusar) => {
      this.espera = { resolver, recusar }
      this.relogio = window.setTimeout(() => this.falhar(), ESPERA_MS)
    })
  }

  private receber(prova: string): void {
    window.clearTimeout(this.relogio)
    this.aoPedirUmToque(false)
    this.prova = prova
    this.espera?.resolver(prova)
    this.espera = undefined
  }

  /** O Turnstile tenta de novo sozinho; aqui só para de fazer a pessoa esperar. */
  private falhar(): void {
    window.clearTimeout(this.relogio)
    this.espera?.recusar(falhaDaVerificacao())
    this.espera = undefined
  }
}
