import { screen } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as arquivos from '../arquivos/salvarNoAparelho.ts'
import { respostasPadrao } from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

vi.mock('../arquivos/salvarNoAparelho.ts', () => ({
  salvarNoAparelho: vi.fn(),
}))

function pdf(nome?: string) {
  return new HttpResponse('%PDF-', {
    headers: {
      'Content-Type': 'application/pdf',
      ...(nome
        ? { 'Content-Disposition': `attachment; filename="${nome}"` }
        : {}),
    },
  })
}

describe('PDF do mês no Mês (#271)', () => {
  beforeEach(() => {
    vi.mocked(arquivos.salvarNoAparelho).mockClear()
    servidor.use(...respostasPadrao())
  })

  it('baixa o PDF do mês aberto e avisa', async () => {
    const pedidos: (string | null)[] = []
    servidor.use(
      http.get(`${API}/relatorios/mes`, async ({ request }) => {
        pedidos.push(new URL(request.url).searchParams.get('mes'))
        await delay(50)
        return pdf('guarda-2026-10.pdf')
      }),
    )
    const { usuario } = renderizarApp('/mes?m=2026-10')
    const botao = screen.getByRole('button', {
      name: 'Baixar o PDF de outubro de 2026',
    })

    await usuario.click(botao)

    expect(botao).toBeDisabled()
    expect(
      await screen.findByText('PDF de outubro de 2026 baixado.'),
    ).toBeInTheDocument()
    expect(botao).toBeEnabled()
    expect(pedidos).toEqual(['2026-10'])
    const [conteudo, nome] = vi.mocked(arquivos.salvarNoAparelho).mock.calls[0]
    expect(nome).toBe('guarda-2026-10.pdf')
    expect(await conteudo.text()).toBe('%PDF-')
  })

  it('sem o nome do servidor, usa guarda-AAAA-MM.pdf', async () => {
    servidor.use(http.get(`${API}/relatorios/mes`, () => pdf()))
    const { usuario } = renderizarApp('/mes?m=2026-10')

    await usuario.click(screen.getByRole('button', { name: /^Baixar o PDF/ }))

    await screen.findByText(/baixado/)
    expect(vi.mocked(arquivos.salvarNoAparelho).mock.calls[0][1]).toBe(
      'guarda-2026-10.pdf',
    )
  })

  it('sem conexão, avisa que precisa de internet e deixa tentar de novo', async () => {
    servidor.use(
      http.get(`${API}/relatorios/mes`, () => HttpResponse.error(), {
        once: true,
      }),
      http.get(`${API}/relatorios/mes`, () => pdf('guarda-2026-10.pdf')),
    )
    const { usuario } = renderizarApp('/mes?m=2026-10')

    await usuario.click(screen.getByRole('button', { name: /^Baixar o PDF/ }))

    expect(
      await screen.findByText('Sem conexão. O PDF precisa de internet.'),
    ).toBeInTheDocument()
    expect(arquivos.salvarNoAparelho).not.toHaveBeenCalled()

    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(
      await screen.findByText('PDF de outubro de 2026 baixado.'),
    ).toBeInTheDocument()
  })

  it('mostra a mensagem do servidor quando ele recusa', async () => {
    servidor.use(
      http.get(`${API}/relatorios/mes`, () =>
        HttpResponse.json(
          { title: 'Erro', status: 500, detail: 'Falhou do lado de lá.' },
          {
            status: 500,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    const { usuario } = renderizarApp('/mes?m=2026-10')

    await usuario.click(screen.getByRole('button', { name: /^Baixar o PDF/ }))

    expect(await screen.findByText('Falhou do lado de lá.')).toBeInTheDocument()
  })
})
