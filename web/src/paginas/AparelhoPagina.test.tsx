import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guardarNaFila, lerFila } from '../fila/banco.ts'
import { guardarCopia, lerInfo } from '../offline/copia.ts'
import {
  CHAVE_VER_SEM_INTERNET,
  lerVerSemInternet,
} from '../preferencias/verSemInternet.ts'
import {
  cartao,
  conta,
  COPIA_VAZIA,
  MERCADO,
  respostasPadrao,
  transacao,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const GERADA_HOJE = new Date(2026, 11, 10, 13, 50).toISOString()

describe('Conta › Dados neste aparelho (#340, ADR-0041)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 10, 14, 0))
    servidor.use(...respostasPadrao())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function comCopia() {
    await guardarCopia({
      ...COPIA_VAZIA,
      geradaEm: GERADA_HOJE,
      transacoes: [
        transacao({ id: 'a', data: '2026-03-02' }),
        transacao({ id: 'b', data: '2026-12-02' }),
      ],
      contas: [conta()],
      cartoes: [cartao()],
    })
  }

  it('a Conta leva à tela, no grupo "Seus dados"', async () => {
    const { usuario, roteador } = renderizarApp('/conta')

    await usuario.click(
      await screen.findByRole('link', { name: /Dados neste aparelho/ }),
    )

    expect(roteador.state.location.pathname).toBe('/conta/aparelho')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Dados neste aparelho' }),
    ).toBeInTheDocument()
  })

  it('mostra quando foi atualizado, o período e quantos lançamentos e contas', async () => {
    await comCopia()

    renderizarApp('/conta/aparelho')

    expect(
      await screen.findByText('Atualizado hoje, 13:50'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'janeiro a dezembro de 2026 · 2 lançamentos · 1 conta · 1 cartão',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('switch', { name: 'Ver sem internet' }),
    ).toHaveAttribute('aria-checked', 'true')
    expect(
      screen.getByText(
        'Ficam criptografados, com uma chave que não sai deste aparelho.',
      ),
    ).toBeInTheDocument()
  })

  it('desligar "Ver sem internet" apaga a cópia na hora e fica guardado no aparelho', async () => {
    await comCopia()
    const { usuario } = renderizarApp('/conta/aparelho')
    await screen.findByText('Atualizado hoje, 13:50')

    await usuario.click(
      screen.getByRole('switch', { name: 'Ver sem internet' }),
    )

    expect(await screen.findByText('Nada guardado agora')).toBeInTheDocument()
    expect(await lerInfo()).toBeUndefined()
    expect(lerVerSemInternet()).toBe(false)
    expect(localStorage.getItem(CHAVE_VER_SEM_INTERNET)).toBe('nao')
  })

  it('ligar de novo pede uma cópia nova', async () => {
    localStorage.setItem(CHAVE_VER_SEM_INTERNET, 'nao')
    servidor.use(
      http.get(`${API}/eu/copia-offline`, () =>
        HttpResponse.json({ ...COPIA_VAZIA, geradaEm: GERADA_HOJE }),
      ),
    )
    const { usuario } = renderizarApp('/conta/aparelho')
    expect(
      await screen.findByText('"Ver sem internet" está desligado'),
    ).toBeInTheDocument()

    await usuario.click(
      screen.getByRole('switch', { name: 'Ver sem internet' }),
    )

    expect(
      await screen.findByText('Atualizado hoje, 13:50'),
    ).toBeInTheDocument()
  })

  it('"Apagar dados deste aparelho" pede confirmação, apaga a cópia e não mexe na fila', async () => {
    await comCopia()
    await guardarNaFila({
      id: 'pendente',
      valor: 10,
      data: '2026-12-10',
      categoriaId: MERCADO.id,
    })
    const { usuario } = renderizarApp('/conta/aparelho')
    await screen.findByText('Atualizado hoje, 13:50')

    await usuario.click(
      screen.getByRole('button', { name: 'Apagar dados deste aparelho' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(await lerInfo()).toBeDefined()

    await usuario.click(
      screen.getByRole('button', { name: 'Apagar dados deste aparelho' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Apagar mesmo' }))

    expect(
      await screen.findByText(
        'Os dados deste aparelho foram apagados. Uma cópia nova volta na próxima atualização.',
      ),
    ).toBeInTheDocument()
    await waitFor(async () => expect(await lerInfo()).toBeUndefined())
    expect(await lerFila()).toHaveLength(1)
  })

  it('sem cópia, não dá para apagar', async () => {
    renderizarApp('/conta/aparelho')

    expect(await screen.findByText('Nada guardado agora')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Apagar dados deste aparelho' }),
    ).toBeDisabled()
  })
})
