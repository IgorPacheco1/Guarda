import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guardarCopia } from '../offline/copia.ts'
import {
  COPIA_VAZIA,
  respostasPadrao,
  sessaoPadrao,
  transacao,
  vencimento,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

/** A API sem resposta, como em modo avião (também a conferência da sessão e a cópia). */
function semInternet() {
  servidor.use(
    http.get(`${API}/eu`, () => HttpResponse.error()),
    http.get(`${API}/eu/copia-offline`, () => HttpResponse.error()),
    http.get(`${API}/transacoes`, () => HttpResponse.error()),
    http.get(`${API}/saldo`, () => HttpResponse.error()),
    http.get(`${API}/resumo`, () => HttpResponse.error()),
    http.get(`${API}/resumo/diario`, () => HttpResponse.error()),
    http.get(`${API}/contas/vencimentos`, () => HttpResponse.error()),
    http.get(`${API}/cartoes`, () => HttpResponse.error()),
    http.get(`${API}/cartoes/faturas`, () => HttpResponse.error()),
  )
}

const FEIRA = transacao({
  id: 'feira',
  data: '2026-12-08',
  valor: 52.9,
  descricao: 'Feira',
})

describe('Mês sem internet (#336, ADR-0041)', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 10, 14, 0)) // 10/12/2026
    servidor.use(...respostasPadrao())
    await guardarCopia({
      ...COPIA_VAZIA,
      geradaEm: new Date(2026, 11, 10, 13, 50).toISOString(),
      transacoes: [FEIRA],
      vencimentos: [
        vencimento({ descricao: 'Internet', vencimento: '2026-12-12' }),
      ],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('mostra a faixa, o saldo, a lista e as próximas contas da cópia, sem o botão de pagar', async () => {
    semInternet()

    renderizarApp('/mes?m=2026-12')

    expect(
      await screen.findByText('Sem internet · dados de hoje, 13:50'),
    ).toBeInTheDocument()
    const saldo = await screen.findByRole('region', { name: 'Saldo do mês' })
    expect(await within(saldo).findByText('-R$ 52,90')).toBeInTheDocument()
    expect(await screen.findByText('Feira')).toBeInTheDocument()
    expect(await screen.findByText('Internet')).toBeInTheDocument()
    expect(
      screen.getByText('Para pagar, conecte-se à internet.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pagar Internet' })).toBeNull()
  })

  it('um mês fora da cópia mostra que não está no aparelho e leva ao mês atual', async () => {
    semInternet()

    const { roteador } = renderizarApp('/mes?m=2025-06')

    expect(
      await screen.findByText('Este mês não está no aparelho'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Sem internet, dá para ver de janeiro a dezembro de 2026. Conecte-se para ver este mês.',
      ),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Ir para dezembro de 2026' }),
    )

    expect(roteador.state.location.search).toBe('?m=2026-12')
    expect(await screen.findByText('Feira')).toBeInTheDocument()
  })

  it('um pedido antigo que falha depois de a conexão voltar não religa a faixa (#409)', async () => {
    let falhar = () => {}
    const espera = new Promise<void>((resolver) => {
      falhar = resolver
    })
    semInternet()
    let pedidos = 0
    servidor.use(
      http.get(`${API}/saldo`, async () => {
        pedidos++
        await espera
        return HttpResponse.error()
      }),
    )
    renderizarApp('/mes?m=2026-12')
    await screen.findByText('Sem internet · dados de hoje, 13:50')
    expect(pedidos).toBeGreaterThan(0)

    servidor.use(...sessaoPadrao(), ...respostasPadrao())
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() =>
      expect(screen.queryByText(/Sem internet · dados de/)).toBeNull(),
    )
    falhar()
    await act(() => new Promise((resolver) => setTimeout(resolver, 50)))

    expect(screen.queryByText(/Sem internet · dados de/)).toBeNull()
  })

  it('quando a conexão volta, busca na API e a faixa some', async () => {
    semInternet()
    renderizarApp('/mes?m=2026-12')
    await screen.findByText('Sem internet · dados de hoje, 13:50')

    servidor.use(...sessaoPadrao(), ...respostasPadrao())
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    expect(
      await screen.findByText('Nenhum lançamento em dezembro de 2026'),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByText(/Sem internet · dados de/)).toBeNull(),
    )
  })
})

describe('Mês sem internet e sem cópia (#336)', () => {
  it('continua como antes: mostra o erro, sem faixa', async () => {
    servidor.use(...respostasPadrao())
    semInternet()

    renderizarApp('/mes?m=2026-12')

    expect(
      (
        await screen.findAllByText(
          'Não foi possível falar com o servidor. Confira sua conexão e tente de novo.',
        )
      ).length,
    ).toBeGreaterThan(0)
    expect(screen.queryByText(/Sem internet · dados de/)).toBeNull()
  })
})
