import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { salvarVerSemInternet } from '../preferencias/verSemInternet.ts'
import { COPIA_VAZIA, transacao } from '../testes/dados.ts'
import { esperarPedidosTerminarem } from '../testes/pedidosEmAndamento.ts'
import { API, servidor } from '../testes/servidor.ts'
import {
  apagarCopiaDaSessaoEncerrada,
  ATRASO_DEPOIS_DE_MUDAR_MS,
  cancelarAtualizacaoDaCopia,
  INTERVALO_MINIMO_MS,
  pedirAtualizacaoDaCopia,
} from './atualizacao.ts'
import { guardarCopia, lerInfo, lerMes } from './copia.ts'

const NOVA = transacao({ data: '2026-12-08', descricao: 'Feira' })

/** O `geradaEm` da n-ésima cópia que o servidor falso devolve. */
function geradaEm(n: number): string {
  return `2026-12-10T15:00:0${n}Z`
}

/**
 * Responde a cópia contando os pedidos; `resposta` troca o que o servidor devolve. Por padrão,
 * cada cópia vem com um `geradaEm` próprio, para o teste esperar que ela seja gravada.
 */
function servidorDaCopia(resposta?: () => Response) {
  const pedidos = { total: 0 }
  servidor.use(
    http.get(`${API}/eu/copia-offline`, () => {
      pedidos.total += 1
      return resposta
        ? resposta()
        : HttpResponse.json({
            ...COPIA_VAZIA,
            geradaEm: geradaEm(pedidos.total),
            transacoes: [NOVA],
          })
    }),
  )
  return pedidos
}

/** Espera a n-ésima cópia chegar ao aparelho (nada fica gravando depois do teste). */
async function esperarGravar(n: number) {
  await vi.waitFor(async () =>
    expect((await lerInfo())?.geradaEm).toBe(geradaEm(n)),
  )
}

describe('quando a cópia é baixada de novo (#335, ADR-0041)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2026-12-10T15:00:00Z'))
  })
  afterEach(() => {
    cancelarAtualizacaoDaCopia()
    vi.useRealTimers()
  })

  it('na hora, ao confirmar a sessão, baixa e guarda a cópia', async () => {
    const pedidos = servidorDaCopia()

    pedirAtualizacaoDaCopia({ imediata: true })
    await vi.advanceTimersByTimeAsync(0)

    await esperarGravar(1)
    expect(await lerMes('2026-12')).toEqual([NOVA])
    expect(pedidos.total).toBe(1)
  })

  it('depois de mudar dados, espera um pouco e junta várias mudanças numa busca só', async () => {
    const pedidos = servidorDaCopia()

    pedirAtualizacaoDaCopia()
    pedirAtualizacaoDaCopia()
    pedirAtualizacaoDaCopia()
    await vi.advanceTimersByTimeAsync(ATRASO_DEPOIS_DE_MUDAR_MS - 1)
    expect(pedidos.total).toBe(0)

    await vi.advanceTimersByTimeAsync(1)
    await esperarGravar(1)
    expect(pedidos.total).toBe(1)
  })

  it('nunca busca duas vezes dentro do intervalo mínimo: a segunda fica para depois', async () => {
    const pedidos = servidorDaCopia()
    pedirAtualizacaoDaCopia({ imediata: true })
    await vi.advanceTimersByTimeAsync(0)
    await esperarGravar(1)

    pedirAtualizacaoDaCopia({ imediata: true })
    await vi.advanceTimersByTimeAsync(INTERVALO_MINIMO_MS - 1_000)
    expect(pedidos.total).toBe(1)

    await vi.advanceTimersByTimeAsync(1_000)
    await esperarGravar(2)
    expect(pedidos.total).toBe(2)
  })

  it('com "Ver sem internet" desligado, não busca nem guarda nada', async () => {
    salvarVerSemInternet(false)
    const pedidos = servidorDaCopia()

    pedirAtualizacaoDaCopia({ imediata: true })
    await vi.advanceTimersByTimeAsync(INTERVALO_MINIMO_MS)

    expect(pedidos.total).toBe(0)
    expect(await lerInfo()).toBeUndefined()
  })

  it('uma busca que termina depois de sair da conta não grava nada', async () => {
    let responder: (() => void) | undefined
    servidor.use(
      http.get(`${API}/eu/copia-offline`, async () => {
        await new Promise<void>((resolver) => (responder = resolver))
        return HttpResponse.json({ ...COPIA_VAZIA, transacoes: [NOVA] })
      }),
    )

    pedirAtualizacaoDaCopia({ imediata: true })
    await vi.advanceTimersByTimeAsync(0)
    await vi.waitFor(() => expect(responder).toBeDefined())
    cancelarAtualizacaoDaCopia()
    responder?.()
    await esperarPedidosTerminarem()

    expect(await lerInfo()).toBeUndefined()
  })

  it('se a busca falha, a cópia que já havia continua', async () => {
    await guardarCopia({ ...COPIA_VAZIA, transacoes: [NOVA] })
    const pedidos = servidorDaCopia(() =>
      HttpResponse.json(
        { title: 'Muitas atualizações', status: 429, detail: 'Espere.' },
        { status: 429 },
      ),
    )

    pedirAtualizacaoDaCopia({ imediata: true })
    await vi.advanceTimersByTimeAsync(0)
    await vi.waitFor(() => expect(pedidos.total).toBe(1))

    expect(await lerMes('2026-12')).toEqual([NOVA])
  })
})

describe('sessão encerrada pelo servidor (#335)', () => {
  it('apaga a cópia e diz que havia uma', async () => {
    await guardarCopia(COPIA_VAZIA)

    expect(await apagarCopiaDaSessaoEncerrada()).toBe(true)
    expect(await lerInfo()).toBeUndefined()
  })

  it('sem cópia, diz que não havia', async () => {
    expect(await apagarCopiaDaSessaoEncerrada()).toBe(false)
  })
})
