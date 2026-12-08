import { abrirNoAparelho } from '../arquivos/abrirNoAparelho.ts'
import { salvarNoAparelho } from '../arquivos/salvarNoAparelho.ts'

/**
 * Como as contas chegam ao calendário do aparelho, num toque só (#310, ADR-0040):
 *
 * - **compartilhar** (Android e outros celulares que compartilham arquivos): o `.ics` vai direto
 *   para o app de calendário pela folha de compartilhar do sistema;
 * - **abrir** (iPhone, iPad e Safari do Mac): abrir o `.ics` mostra o calendário com "Adicionar
 *   todos";
 * - **baixar** (computador e o resto): o arquivo é baixado, com uma linha dizendo como abrir.
 */
export type Caminho = 'compartilhar' | 'abrir' | 'baixar'

/** O que o aparelho diz de si; vem do `navigator`, e os testes passam o que quiserem. */
export type Aparelho = {
  userAgent: string
  plataforma: string
  pontosDeToque: number
  /** Se o navegador compartilha este arquivo (Web Share com arquivo). */
  compartilhaArquivo: boolean
}

export function aparelhoAtual(arquivo: File): Aparelho {
  return {
    userAgent: navigator.userAgent,
    plataforma: navigator.platform,
    pontosDeToque: navigator.maxTouchPoints ?? 0,
    compartilhaArquivo:
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function' &&
      navigator.canShare({ files: [arquivo] }),
  }
}

/** iPhone, iPod e iPad (o iPad novo diz que é um Mac, mas tem toque). */
function ehIos({ userAgent, plataforma, pontosDeToque }: Aparelho): boolean {
  return (
    /iPhone|iPad|iPod/.test(userAgent) ||
    (plataforma === 'MacIntel' && pontosDeToque > 1)
  )
}

/** O Safari do Mac: abre o `.ics` direto no Calendário. Chrome, Firefox e Edge no Mac baixam. */
function ehSafariDoMac({ userAgent }: Aparelho): boolean {
  return (
    /Macintosh/.test(userAgent) &&
    /Safari/.test(userAgent) &&
    !/Chrome|Chromium|CriOS|Firefox|FxiOS|Edg/.test(userAgent)
  )
}

/** Celular ou tablet (onde compartilhar faz sentido; no computador, a folha de compartilhar não tem calendário). */
function ehCelular({ userAgent }: Aparelho): boolean {
  return /Android|Mobi/.test(userAgent)
}

export function escolherCaminho(aparelho: Aparelho): Caminho {
  if (ehIos(aparelho) || ehSafariDoMac(aparelho)) return 'abrir'
  if (ehCelular(aparelho) && aparelho.compartilhaArquivo) return 'compartilhar'
  return 'baixar'
}

/** O que aconteceu, para a tela dizer à pessoa o próximo passo. */
export type Resultado = 'compartilhado' | 'aberto' | 'baixado' | 'cancelado'

/**
 * Leva o arquivo pelo caminho escolhido. Se o compartilhamento for recusado pelo navegador (por
 * exemplo, porque demorou demais desde o toque), baixa no lugar: o arquivo chega de qualquer jeito.
 */
export async function levarAoCalendario(
  arquivo: File,
  caminho: Caminho,
): Promise<Resultado> {
  if (caminho === 'abrir') {
    abrirNoAparelho(arquivo)
    return 'aberto'
  }
  if (caminho === 'compartilhar') {
    try {
      await navigator.share({ files: [arquivo], title: arquivo.name })
      return 'compartilhado'
    } catch (erro) {
      // A pessoa fechou a folha de compartilhar: nada a fazer.
      if (erro instanceof DOMException && erro.name === 'AbortError') {
        return 'cancelado'
      }
    }
  }
  salvarNoAparelho(arquivo, arquivo.name)
  return 'baixado'
}
