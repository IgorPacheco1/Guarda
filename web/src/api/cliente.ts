/**
 * Cliente HTTP do app: o único lugar que sabe fazer pedidos para a API. As telas usam as
 * funções de categorias.ts, transacoes.ts e saldo.ts, e nunca chamam o fetch direto.
 */
import type { ErroDeCampo, Problema, TokenCsrf } from './tipos.ts'

/**
 * Endereço base da API. O padrão "/api/v1" é relativo: no desenvolvimento, o proxy do Vite
 * repassa tudo que começa com /api para o backend (ver vite.config.ts), então não há CORS.
 */
export const URL_BASE = import.meta.env.VITE_API_URL ?? '/api/v1'

/**
 * Erro vindo da API (ou da falta dela), pronto para a tela mostrar.
 *
 * A API responde os erros no formato ProblemDetail (RFC 9457): `title`, `detail` e, nos dados
 * inválidos, a lista `erros` por campo. Esta classe guarda isso com nomes em português.
 */
export class ErroDaApi extends Error {
  /** Status HTTP. 0 quando nem deu para falar com o servidor (sem internet, backend fora). */
  readonly status: number
  readonly titulo: string
  /** Erros por campo (só nos 400 de dados inválidos). */
  readonly erros: ErroDeCampo[]
  /**
   * As primeiras linhas de um CSV que o servidor não reconheceu (só no 422 da prévia da
   * importação, #277), para a tela de indicar as colunas.
   */
  readonly primeirasLinhas: string[][]

  constructor(
    status: number,
    titulo: string,
    detalhe: string,
    erros: ErroDeCampo[] = [],
    primeirasLinhas: string[][] = [],
  ) {
    super(detalhe)
    this.name = 'ErroDaApi'
    this.status = status
    this.titulo = titulo
    this.erros = erros
    this.primeirasLinhas = primeirasLinhas
  }

  /** A mensagem para mostrar ao usuário (o `detail` do ProblemDetail). */
  get detalhe(): string {
    return this.message
  }

  /** Mensagem do erro de um campo, para mostrar embaixo dele no formulário. */
  erroDoCampo(campo: string): string | undefined {
    return this.erros.find((erro) => erro.campo === campo)?.mensagem
  }
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/** Só estes pedidos mudam dados, então só eles precisam do token CSRF (ADR-0020). */
function alteraDados(metodo: Metodo): boolean {
  return metodo !== 'GET'
}

/** Título do 403 de token CSRF ausente ou vencido (shared/TratadorGlobalDeErros). */
const TITULO_DO_ERRO_DE_CSRF = 'Sessão desatualizada'

/* ----------------------------------------------------------------- CSRF */

/**
 * O token CSRF da sessão (ADR-0020). Fica só em memória, nunca no armazenamento do aparelho: ele
 * é pedido a `GET /auth/csrf` na primeira vez que um pedido que muda dados precisa dele, e
 * descartado quando a sessão muda (entrar, cadastrar, sair), porque o servidor troca o token.
 * O service worker tem a sua própria cópia, pelo mesmo motivo.
 */
let tokenCsrf: TokenCsrf | null = null
let buscaDoToken: Promise<TokenCsrf> | null = null

export function descartarTokenCsrf(): void {
  tokenCsrf = null
}

function obterTokenCsrf(tempoLimiteMs?: number): Promise<TokenCsrf> {
  if (tokenCsrf) return Promise.resolve(tokenCsrf)
  // Vários pedidos ao mesmo tempo esperam a mesma busca, em vez de pedir um token cada.
  buscaDoToken ??= requisicao<TokenCsrf>('GET', '/auth/csrf', { tempoLimiteMs })
    .then((token) => (tokenCsrf = token))
    .finally(() => {
      buscaDoToken = null
    })
  return buscaDoToken
}

/* --------------------------------------------------------- sessão perdida */

let aoPerderASessao: (() => void) | undefined

/**
 * Quem cuida da sessão (src/sessao) registra aqui o que fazer quando a API responde 401 no meio
 * do uso: a sessão venceu ou foi encerrada em outro lugar. No service worker nada é registrado:
 * lá, o 401 só deixa o lançamento na fila (src/fila/envio.ts).
 */
export function definirAoPerderASessao(funcao: (() => void) | undefined): void {
  aoPerderASessao = funcao
}

let aoAlterarDados: (() => void) | undefined

/**
 * Quem cuida da cópia para usar sem internet registra aqui o que fazer depois de um pedido que
 * mudou dados e deu certo (lançar, editar, excluir, importar, pagar): a cópia fica velha e é
 * baixada de novo (#335, ADR-0041). Os pedidos de `/auth` não contam.
 */
export function definirAoAlterarDados(funcao: (() => void) | undefined): void {
  aoAlterarDados = funcao
}

/** Parâmetros de consulta (?de=...&ate=...). Os valores `undefined` são ignorados. */
export type Parametros = Record<string, string | undefined>

type Opcoes = {
  /** Vai em JSON; um `FormData` vai como está, em multipart (o upload da importação, #277). */
  corpo?: unknown
  parametros?: Parametros
  /** Cabeçalhos a mais, como a prova da proteção contra robôs (#366). */
  cabecalhos?: Record<string, string>
  /**
   * Desiste do pedido depois deste tempo (#100). Uma rede ruim às vezes nem falha nem
   * responde; sem um limite, a tela ficaria esperando para sempre.
   */
  tempoLimiteMs?: number
}

/**
 * Faz um pedido para a API e devolve o corpo da resposta já convertido do JSON.
 * Em caso de erro, lança um ErroDaApi.
 *
 * Nos pedidos que mudam dados, manda o token CSRF; se o servidor disser que ele está vencido
 * (403 "Sessão desatualizada"), pede um novo e repete o pedido uma vez (ADR-0020). Um 401 fora
 * de `/auth` avisa quem cuida da sessão (ver `definirAoPerderASessao`).
 */
export async function requisicao<T>(
  metodo: Metodo,
  caminho: string,
  opcoes: Opcoes = {},
): Promise<T> {
  try {
    let resposta: T
    try {
      resposta = await enviar<T>(metodo, caminho, opcoes)
    } catch (erro) {
      if (!alteraDados(metodo) || !ehErroDeCsrf(erro)) throw erro
      descartarTokenCsrf()
      resposta = await enviar<T>(metodo, caminho, opcoes)
    }
    if (alteraDados(metodo) && !caminho.startsWith('/auth/')) {
      aoAlterarDados?.()
    }
    return resposta
  } catch (erro) {
    // /auth/entrar e /auth/cadastro respondem 401/403 por motivos próprios (senha errada...).
    if (
      erro instanceof ErroDaApi &&
      erro.status === 401 &&
      !caminho.startsWith('/auth/')
    ) {
      aoPerderASessao?.()
    }
    throw erro
  }
}

function ehErroDeCsrf(erro: unknown): boolean {
  return (
    erro instanceof ErroDaApi &&
    erro.status === 403 &&
    erro.titulo === TITULO_DO_ERRO_DE_CSRF
  )
}

async function enviar<T>(
  metodo: Metodo,
  caminho: string,
  { corpo, parametros, cabecalhos, tempoLimiteMs }: Opcoes,
): Promise<T> {
  const temCorpo = corpo !== undefined
  // FormData: o navegador monta o multipart e põe o Content-Type com o separador certo.
  const formulario = corpo instanceof FormData
  const csrf = alteraDados(metodo) ? await obterTokenCsrf(tempoLimiteMs) : null

  let resposta: Response
  try {
    resposta = await fetch(URL_BASE + caminho + consulta(parametros), {
      method: metodo,
      headers: {
        Accept: 'application/json, application/problem+json',
        ...(temCorpo && !formulario
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(csrf ? { [csrf.cabecalho]: csrf.token } : {}),
        ...cabecalhos,
      },
      body: formulario ? corpo : temCorpo ? JSON.stringify(corpo) : undefined,
      signal:
        tempoLimiteMs === undefined
          ? undefined
          : AbortSignal.timeout(tempoLimiteMs),
    })
  } catch {
    // O fetch só falha assim quando não houve resposta nenhuma (rede ou servidor fora do ar)
    // ou quando passou do tempo limite. Nos dois casos, para o app é "sem conexão".
    throw new ErroDaApi(
      0,
      'Sem conexão',
      'Não foi possível falar com o servidor. Confira sua conexão e tente de novo.',
    )
  }

  if (!resposta.ok) {
    throw await erroDaResposta(resposta)
  }
  if (resposta.status === 204) {
    // 204 No Content (por exemplo, numa exclusão): não há corpo para ler.
    return undefined as T
  }
  return (await resposta.json()) as T
}

/** Um arquivo devolvido pela API (#269), com o nome que o servidor sugeriu. */
export type ArquivoBaixado = {
  conteudo: Blob
  /** Nome do `Content-Disposition`; `undefined` se o servidor não mandar. */
  nome: string | undefined
}

/**
 * Baixa um arquivo da API (por exemplo, o `.zip` da exportação, #269). Como `requisicao`, mas
 * devolve o corpo como `Blob`, e não como JSON. Só GET: baixar não muda dados, então não leva
 * token CSRF. Os erros são os mesmos (`ErroDaApi`), e o 401 também avisa quem cuida da sessão.
 */
export async function baixarArquivo(
  caminho: string,
  parametros?: Parametros,
): Promise<ArquivoBaixado> {
  let resposta: Response
  try {
    resposta = await fetch(URL_BASE + caminho + consulta(parametros), {
      headers: { Accept: '*/*' },
    })
  } catch {
    throw new ErroDaApi(
      0,
      'Sem conexão',
      'Não foi possível falar com o servidor. Confira sua conexão e tente de novo.',
    )
  }
  if (!resposta.ok) {
    const erro = await erroDaResposta(resposta)
    if (erro.status === 401) aoPerderASessao?.()
    throw erro
  }
  return {
    conteudo: await resposta.blob(),
    nome: nomeDoArquivo(resposta.headers.get('Content-Disposition')),
  }
}

/** O nome em `attachment; filename="guarda-dados-2026-11-02.zip"`. */
export function nomeDoArquivo(disposicao: string | null): string | undefined {
  const nome = disposicao?.match(/filename="?([^";]+)"?/)?.[1]?.trim()
  return nome || undefined
}

function consulta(parametros?: Parametros): string {
  if (!parametros) {
    return ''
  }
  const busca = new URLSearchParams()
  for (const [nome, valor] of Object.entries(parametros)) {
    if (valor !== undefined) {
      busca.set(nome, valor)
    }
  }
  const texto = busca.toString()
  return texto ? `?${texto}` : ''
}

/** Lê o ProblemDetail da resposta. Se o corpo não for JSON, usa uma mensagem padrão. */
async function erroDaResposta(resposta: Response): Promise<ErroDaApi> {
  try {
    const problema = (await resposta.json()) as Problema & {
      primeirasLinhas?: unknown
    }
    return new ErroDaApi(
      resposta.status,
      problema.title ?? 'Erro',
      problema.detail ?? mensagemPadrao(resposta.status),
      (problema.erros ?? []).map((erro) => ({
        campo: erro.campo ?? '',
        mensagem: erro.mensagem ?? '',
      })),
      // Só o 422 da importação manda as primeiras linhas (#277); qualquer outra coisa é lista vazia.
      Array.isArray(problema.primeirasLinhas)
        ? (problema.primeirasLinhas as string[][])
        : [],
    )
  } catch {
    return new ErroDaApi(
      resposta.status,
      'Erro',
      mensagemPadrao(resposta.status),
    )
  }
}

function mensagemPadrao(status: number): string {
  if (status >= 500) {
    return 'O servidor não respondeu como esperado. Tente de novo em instantes.'
  }
  return 'Não foi possível concluir a operação.'
}
