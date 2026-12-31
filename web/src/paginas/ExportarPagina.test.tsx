import { screen } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as arquivos from '../arquivos/salvarNoAparelho.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

vi.mock('../arquivos/salvarNoAparelho.ts', () => ({
  salvarNoAparelho: vi.fn(),
}))

function zip() {
  return new HttpResponse('PK', {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition':
        'attachment; filename="guarda-dados-2026-12-07.zip"',
    },
  })
}

describe('Exportar meus dados (#269)', () => {
  beforeEach(() => vi.mocked(arquivos.salvarNoAparelho).mockClear())

  it('a Conta tem o grupo "Seus dados", que leva à tela de exportar', async () => {
    const { usuario, roteador } = renderizarApp('/conta')

    expect(
      screen.getByRole('heading', { level: 2, name: 'Seus dados' }),
    ).toBeInTheDocument()
    await usuario.click(
      screen.getByRole('link', { name: /^Exportar meus dados/ }),
    )

    expect(roteador.state.location.pathname).toBe('/conta/exportar')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Exportar meus dados' }),
    ).toBeInTheDocument()
    expect(screen.getByText('transacoes.csv')).toBeInTheDocument()
    expect(
      screen.getByText('cartoes.csv e faturas_pagas.csv'),
    ).toBeInTheDocument()
    expect(screen.getByText('categorias.csv')).toBeInTheDocument()
    expect(screen.getByText('LEIAME.txt')).toBeInTheDocument()
  })

  it('baixa o .zip com o nome que o servidor mandou', async () => {
    servidor.use(
      http.get(`${API}/eu/exportacao`, async () => {
        await delay(50)
        return zip()
      }),
    )
    const { usuario } = renderizarApp('/conta/exportar')

    await usuario.click(
      screen.getByRole('button', { name: 'Baixar meus dados (.zip)' }),
    )

    expect(screen.getByRole('button', { name: 'Preparando…' })).toBeDisabled()
    expect(
      await screen.findByText(
        'Pronto: guarda-dados-2026-12-07.zip foi baixado.',
      ),
    ).toBeInTheDocument()
    expect(arquivos.salvarNoAparelho).toHaveBeenCalledOnce()
    const [conteudo, nome] = vi.mocked(arquivos.salvarNoAparelho).mock.calls[0]
    expect(nome).toBe('guarda-dados-2026-12-07.zip')
    expect(await conteudo.text()).toBe('PK')
  })

  it('sem o nome do servidor, usa um nome padrão', async () => {
    servidor.use(http.get(`${API}/eu/exportacao`, () => new HttpResponse('PK')))
    const { usuario } = renderizarApp('/conta/exportar')

    await usuario.click(
      screen.getByRole('button', { name: 'Baixar meus dados (.zip)' }),
    )

    expect(
      await screen.findByText('Pronto: guarda-dados.zip foi baixado.'),
    ).toBeInTheDocument()
  })

  it('sem conexão, explica que precisa de internet e deixa tentar de novo', async () => {
    servidor.use(
      http.get(`${API}/eu/exportacao`, () => HttpResponse.error(), {
        once: true,
      }),
      http.get(`${API}/eu/exportacao`, () => zip()),
    )
    const { usuario } = renderizarApp('/conta/exportar')

    await usuario.click(
      screen.getByRole('button', { name: 'Baixar meus dados (.zip)' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A exportação precisa de internet',
    )
    expect(arquivos.salvarNoAparelho).not.toHaveBeenCalled()

    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(
      await screen.findByText(/guarda-dados-2026-12-07.zip foi baixado/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('mostra a mensagem do servidor quando ele recusa', async () => {
    servidor.use(
      http.get(`${API}/eu/exportacao`, () =>
        HttpResponse.json(
          {
            title: 'Muitas requisições',
            status: 429,
            detail: 'Muitas requisições. Tente de novo em 30 segundos.',
          },
          {
            status: 429,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { usuario } = renderizarApp('/conta/exportar')

    await usuario.click(
      screen.getByRole('button', { name: 'Baixar meus dados (.zip)' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Muitas requisições. Tente de novo em 30 segundos.',
    )
  })
})
