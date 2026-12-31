import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guardarCopia } from '../offline/copia.ts'
import { salvarVisaoDasContas } from '../preferencias/visaoDasContas.ts'
import {
  COPIA_VAZIA,
  respostasPadrao,
  sessaoPadrao,
  vencimento,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'
import { MENSAGEM_FORA_DA_COPIA } from './conexao.ts'

/** A API sem resposta, como em modo avião (também a sessão e a cópia). */
function semInternet() {
  servidor.use(
    http.get(`${API}/eu`, () => HttpResponse.error()),
    http.get(`${API}/eu/copia-offline`, () => HttpResponse.error()),
    http.get(`${API}/contas/vencimentos`, () => HttpResponse.error()),
    http.get(`${API}/cartoes`, () => HttpResponse.error()),
    http.get(`${API}/cartoes/faturas`, () => HttpResponse.error()),
  )
}

describe('Contas sem internet (#339, ADR-0041)', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 10, 14, 0)) // 10/12/2026
    servidor.use(...respostasPadrao())
    await guardarCopia({
      ...COPIA_VAZIA,
      vencimentos: [
        // Em aberto na hora da cópia, mas já venceu: a tela mostra como atrasada.
        vencimento({
          contaId: 'aluguel',
          descricao: 'Aluguel',
          vencimento: '2026-12-05',
          situacao: 'EM_ABERTO',
        }),
        vencimento({
          contaId: 'internet',
          descricao: 'Internet',
          vencimento: '2026-12-12',
        }),
      ],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('mostra a lista da cópia, só para ver, com a faixa e o aviso', async () => {
    semInternet()

    renderizarApp('/contas')

    const atrasadas = await screen.findByRole('heading', { name: 'Atrasadas' })
    expect(
      within(atrasadas.closest('section')!).getByText('Aluguel'),
    ).toBeInTheDocument()
    expect(screen.getByText('Internet')).toBeInTheDocument()
    expect(screen.getByText(/Sem internet · dados de/)).toBeInTheDocument()
    expect(
      screen.getByText(
        'Sem internet dá para ver as contas. Para criar, editar ou pagar, conecte-se.',
      ),
    ).toBeInTheDocument()
    // Só para ver: nada de criar, abrir para pagar ou levar ao calendário.
    expect(screen.queryByRole('link', { name: /Nova conta/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Aluguel/ })).toBeNull()
    expect(
      screen.queryByRole('link', { name: /Adicionar ao calendário/ }),
    ).toBeNull()
  })

  it('o calendário também vem da cópia, sem o botão de pagar', async () => {
    salvarVisaoDasContas('calendario')
    semInternet()
    const { usuario } = renderizarApp('/contas')

    await usuario.click(
      await screen.findByRole('button', { name: /12 de dezembro/ }),
    )

    expect(await screen.findByText('Internet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pagar Internet' })).toBeNull()
  })

  it('um mês do calendário além da cópia avisa que não está no aparelho', async () => {
    salvarVisaoDasContas('calendario')
    semInternet()
    const { usuario } = renderizarApp('/contas')
    await screen.findByRole('button', { name: /12 de dezembro/ })

    for (let i = 0; i < 4; i++) {
      await usuario.click(screen.getByRole('button', { name: 'Próximo mês' }))
    }

    expect(await screen.findByText(MENSAGEM_FORA_DA_COPIA)).toBeInTheDocument()
  })

  it('quando a conexão volta, busca na API e volta a dar para criar e pagar', async () => {
    semInternet()
    renderizarApp('/contas')
    await screen.findByText(/Sem internet · dados de/)

    servidor.use(
      ...sessaoPadrao(),
      http.get(`${API}/contas/vencimentos`, () =>
        HttpResponse.json([vencimento({ descricao: 'Luz da API' })]),
      ),
    )
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    expect(await screen.findByText('Luz da API')).toBeInTheDocument()
    expect(screen.queryByText(/Sem internet · dados de/)).toBeNull()
    expect(screen.getByRole('link', { name: /Nova conta/ })).toBeInTheDocument()
  })
})
