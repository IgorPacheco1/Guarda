import {
  buscarCartao,
  buscarFatura,
  listarCartoes,
  listarFaturasDoPeriodo,
} from '../api/cartoes.ts'
import { ErroDaApi } from '../api/cliente.ts'
import { listarVencimentos } from '../api/contas.ts'
import {
  buscarResumo,
  buscarResumoDiario,
  buscarResumoMensal,
} from '../api/resumo.ts'
import { buscarSaldo } from '../api/saldo.ts'
import type {
  Cartao,
  Fatura,
  FaturaDoPeriodo,
  PaginaDeTransacoes,
  Periodo,
  Resumo,
  ResumoDiario,
  ResumoMensal,
  Saldo,
  Transacao,
  Vencimento,
} from '../api/tipos.ts'
import { listarTransacoes, type FiltroDeTransacoes } from '../api/transacoes.ts'
import { hoje, type Mes } from '../formatacao/datas.ts'
import * as calculos from './calculos.ts'
import {
  lerCartoes,
  lerContas,
  lerInfo,
  lerMes,
  lerTodasAsTransacoes,
  mesesEntre,
} from './copia.ts'
import { marcarComInternet, marcarSemInternet } from './estado.ts'

/**
 * Consultas que, sem internet, respondem com a cópia do aparelho (#336, ADR-0041).
 *
 * O app continua indo à API primeiro. Só quando o pedido fica sem resposta (status 0: sem rede
 * ou demora, o mesmo critério da fila) é que a cópia entra, e o estado "sem internet" liga a
 * faixa da tela. Qualquer outro erro da API (400, 500…) segue como erro, como antes. Sem cópia
 * no aparelho, também segue o erro de sempre.
 *
 * Período fora da cópia: `ErroForaDaCopia`, para a tela mostrar "Este mês não está no aparelho".
 */

export class ErroForaDaCopia extends ErroDaApi {
  constructor() {
    super(
      0,
      'Fora do aparelho',
      'Sem internet, e este período não está guardado no aparelho.',
    )
    this.name = 'ErroForaDaCopia'
  }
}

function semResposta(erro: unknown): boolean {
  return erro instanceof ErroDaApi && erro.status === 0
}

/**
 * A ordem dos pedidos: um pedido antigo que falha depois de um mais novo ter tido resposta não diz mais
 * nada sobre a conexão de agora. Sem isso, ao voltar a internet, a faixa "Sem internet" podia religar e
 * ficar presa na tela (#409).
 */
let ultimoPedido = 0
let ultimoComResposta = 0

async function comCopia<T>(
  daApi: () => Promise<T>,
  daCopia: () => Promise<T | undefined>,
): Promise<T> {
  const pedido = ++ultimoPedido
  try {
    const resposta = await daApi()
    ultimoComResposta = Math.max(ultimoComResposta, pedido)
    marcarComInternet()
    return resposta
  } catch (erro) {
    if (!semResposta(erro)) throw erro
    const info = await lerInfo().catch(() => undefined)
    if (!info) throw erro
    if (pedido > ultimoComResposta) marcarSemInternet(info)
    const daCopiaLida = await daCopia().catch(() => undefined)
    if (daCopiaLida === undefined) throw new ErroForaDaCopia()
    return daCopiaLida
  }
}

/** Os lançamentos do período, se todos os meses dele estão na cópia. */
async function transacoesDoPeriodo(
  periodo: Periodo,
): Promise<Transacao[] | undefined> {
  const todas: Transacao[] = []
  for (const mes of mesesEntre(periodo.de, periodo.ate)) {
    const doMes = await lerMes(mes)
    if (!doMes) return undefined
    todas.push(...doMes)
  }
  return calculos.doPeriodo(todas, periodo)
}

export function buscarSaldoOuCopia(periodo: Periodo): Promise<Saldo> {
  return comCopia(
    () => buscarSaldo(periodo),
    async () => {
      const transacoes = await transacoesDoPeriodo(periodo)
      return transacoes && calculos.saldo(transacoes, periodo)
    },
  )
}

export function buscarResumoOuCopia(periodo: Periodo): Promise<Resumo> {
  return comCopia(
    () => buscarResumo(periodo),
    async () => {
      const transacoes = await transacoesDoPeriodo(periodo)
      return transacoes && calculos.resumo(transacoes, periodo)
    },
  )
}

export function buscarResumoDiarioOuCopia(
  periodo: Periodo,
): Promise<ResumoDiario> {
  return comCopia(
    () => buscarResumoDiario(periodo),
    async () => {
      const transacoes = await transacoesDoPeriodo(periodo)
      return transacoes && calculos.resumoDiario(transacoes, periodo)
    },
  )
}

/**
 * Os totais de cada mês, para a Visão geral (#399). A cópia só tem 12 meses: um período maior, ou
 * "tudo" (sem `de`), soma só a parte guardada, e a tela avisa qual é. Como na API, "tudo" começa no
 * mês do primeiro lançamento.
 */
export function buscarResumoMensalOuCopia(periodo: {
  de?: string
  ate: string
}): Promise<ResumoMensal> {
  return comCopia(
    () => buscarResumoMensal(periodo),
    async () => {
      const info = await lerInfo()
      const transacoes = await lerTodasAsTransacoes()
      if (!info || !transacoes) return undefined
      const ate = periodo.ate > info.ate ? info.ate : periodo.ate
      // A cópia vem em ordem de data: a primeira é a mais antiga.
      const primeira = transacoes.find(({ data }) => data <= ate)?.data ?? ate
      const pedido = periodo.de ?? `${primeira.slice(0, 7)}-01`
      const de = pedido < info.de ? info.de : pedido
      if (de > ate) return undefined
      return calculos.resumoMensal(transacoes, { de, ate })
    },
  )
}

/** Uma página dos lançamentos do período, da mais recente para a mais antiga. */
export function listarTransacoesDoPeriodoOuCopia(
  periodo: Periodo,
  numero: number,
  tamanho: number,
): Promise<PaginaDeTransacoes> {
  return comCopia(
    () => listarTransacoes({ periodo, pagina: numero, tamanho }),
    async () => {
      const transacoes = await transacoesDoPeriodo(periodo)
      return transacoes && calculos.pagina(transacoes, numero, tamanho)
    },
  )
}

/** Tamanho de página da API quando o filtro não diz (ADR-0017). */
const TAMANHO_PADRAO = 20

/**
 * A Busca (#338): os mesmos filtros da API sobre todos os lançamentos guardados. Um período que
 * passa da cópia busca só na parte guardada: a tela avisa qual é.
 */
export function listarTransacoesOuCopia(
  filtro: FiltroDeTransacoes,
): Promise<PaginaDeTransacoes> {
  return comCopia(
    () => listarTransacoes(filtro),
    async () => {
      const transacoes = await lerTodasAsTransacoes()
      return (
        transacoes &&
        calculos.pagina(
          calculos.filtrar(transacoes, filtro),
          filtro.pagina ?? 1,
          filtro.tamanho ?? TAMANHO_PADRAO,
        )
      )
    },
  )
}

/**
 * Os vencimentos do período. Diz também se vieram da cópia: sem internet, a tela não oferece
 * pagar (pagar pede conexão). A cópia tem os vencimentos até 3 meses à frente: um período que
 * passa disso (a lista das Contas vai até 1 ano) mostra só a parte guardada (#339); um período
 * todo fora dela é `ErroForaDaCopia`.
 */
export function listarVencimentosOuCopia(
  periodo: Periodo,
): Promise<{ vencimentos: Vencimento[]; daCopia: boolean }> {
  return comCopia<{ vencimentos: Vencimento[]; daCopia: boolean }>(
    async () => ({
      vencimentos: await listarVencimentos(periodo),
      daCopia: false,
    }),
    async () => {
      const info = await lerInfo()
      const contas = await lerContas()
      if (!info || !contas) return undefined
      const guardado = {
        de: periodo.de < info.de ? info.de : periodo.de,
        ate:
          periodo.ate > info.vencimentosAte ? info.vencimentosAte : periodo.ate,
      }
      if (guardado.de > guardado.ate) return undefined
      return {
        vencimentos: calculos.vencimentosDoPeriodo(
          contas.vencimentos,
          guardado,
          hoje(),
        ),
        daCopia: true,
      }
    },
  )
}

/* ---------------------------------------------------- cartões (#411) */

export function listarCartoesOuCopia(): Promise<Cartao[]> {
  return comCopia(listarCartoes, async () => {
    const guardados = await lerCartoes()
    return guardados?.cartoes.map((c) =>
      calculos.cartao(c, guardados.faturas, hoje()),
    )
  })
}

export function buscarCartaoOuCopia(id: string): Promise<Cartao> {
  return comCopia(
    () => buscarCartao(id),
    async () => {
      const guardados = await lerCartoes()
      const encontrado = guardados?.cartoes.find((c) => c.id === id)
      return (
        guardados &&
        encontrado &&
        calculos.cartao(encontrado, guardados.faturas, hoje())
      )
    },
  )
}

/** Uma fatura. A cópia vai de 12 meses atrás a 3 meses à frente: fora disso, `ErroForaDaCopia`. */
export function buscarFaturaOuCopia(id: string, mes: Mes): Promise<Fatura> {
  return comCopia(
    () => buscarFatura(id, mes),
    async () => {
      const info = await lerInfo()
      const guardados = await lerCartoes()
      const cartao = guardados?.cartoes.find((c) => c.id === id)
      if (!info || !guardados || !cartao) return undefined
      if (mes < info.de.slice(0, 7) || mes > info.vencimentosAte.slice(0, 7)) {
        return undefined
      }
      return calculos.fatura(cartao, guardados.faturas, mes, hoje())
    },
  )
}

/**
 * As faturas entre as contas. Uma cópia de antes da #411 não tem os cartões: volta vazio, em vez de esconder
 * as contas, que ela tem.
 */
export function listarFaturasDoPeriodoOuCopia(
  periodo: Periodo,
): Promise<FaturaDoPeriodo[]> {
  return comCopia(
    () => listarFaturasDoPeriodo(periodo),
    async () => {
      const guardados = await lerCartoes()
      return guardados
        ? calculos.faturasDoPeriodo(
            guardados.cartoes,
            guardados.faturas,
            periodo,
            hoje(),
          )
        : []
    },
  )
}
