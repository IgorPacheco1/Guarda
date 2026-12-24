import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it } from 'vitest'
import { respostasPadrao } from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ANONIMO = { situacao: 'anonimo' } as const

function responder(rota: string, status: number, detalhe = '') {
  const recebidos: unknown[] = []
  servidor.use(
    ...respostasPadrao(),
    http.get(`${API}/eu`, () => new HttpResponse(null, { status: 401 })),
    http.post(`${API}/auth/${rota}`, async ({ request }) => {
      recebidos.push(await request.json())
      return status === 204
        ? new HttpResponse(null, { status })
        : HttpResponse.json({ title: 'Erro', detail: detalhe }, { status })
    }),
  )
  return recebidos
}

describe('confirmar o e-mail (#364)', () => {
  it('espera o toque antes de confirmar, e então convida a entrar', async () => {
    const recebidos = responder('confirmar-email', 204)
    const { usuario, roteador } = renderizarApp(
      '/confirmar-email#o-token',
      ANONIMO,
    )
    const botao = await screen.findByRole('button', {
      name: 'Confirmar meu e-mail',
    })
    // Um antivírus que só abre o link não confirma a conta.
    expect(recebidos).toEqual([])

    await usuario.click(botao)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'E-mail confirmado',
      }),
    ).toBeInTheDocument()
    expect(recebidos).toEqual([{ token: 'o-token' }])
    await usuario.click(screen.getByRole('link', { name: 'Entrar' }))
    expect(roteador.state.location.pathname).toBe('/entrar')
  })

  it.each([
    [409, 'E-mail já confirmado', 'Entrar'],
    [410, 'Link vencido', 'Receber outro link'],
    [404, 'Link inválido', 'Receber outro link'],
  ])('com %i mostra "%s"', async (status, titulo, saida) => {
    responder('confirmar-email', status)
    const { usuario } = renderizarApp('/confirmar-email#o-token', ANONIMO)

    await usuario.click(
      await screen.findByRole('button', { name: 'Confirmar meu e-mail' }),
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: titulo }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: saida })).toBeInTheDocument()
  })

  it('sem token no endereço, avisa sem falar com o servidor', async () => {
    const recebidos = responder('confirmar-email', 204)
    renderizarApp('/confirmar-email', ANONIMO)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Link inválido' }),
    ).toBeInTheDocument()
    expect(recebidos).toEqual([])
  })

  it('com o servidor fora do ar, dá para tentar de novo', async () => {
    responder('confirmar-email', 503, 'Tente em instantes.')
    const { usuario } = renderizarApp('/confirmar-email#o-token', ANONIMO)

    await usuario.click(
      await screen.findByRole('button', { name: 'Confirmar meu e-mail' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tente em instantes.',
    )
    expect(
      screen.getByRole('button', { name: 'Confirmar meu e-mail' }),
    ).toBeEnabled()
  })
})

describe('pedir outro link (#364)', () => {
  it('pede o e-mail, confere antes de enviar e não afirma que a conta existe', async () => {
    const recebidos = responder('reenviar-confirmacao', 204)
    const { usuario } = renderizarApp('/confira-seu-email', ANONIMO)

    await usuario.click(
      await screen.findByRole('button', { name: 'Enviar link' }),
    )
    expect(screen.getByText('Informe o e-mail.')).toBeInTheDocument()
    expect(recebidos).toEqual([])

    await usuario.type(screen.getByLabelText('E-mail'), ' ana@email.com ')
    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Se este e-mail ainda precisa ser confirmado',
      ),
    )
    expect(recebidos).toEqual([{ email: 'ana@email.com' }])
  })

  it('sem conexão, avisa', async () => {
    responder('reenviar-confirmacao', 204)
    servidor.use(
      http.post(`${API}/auth/reenviar-confirmacao`, () => HttpResponse.error()),
    )
    const { usuario } = renderizarApp('/confira-seu-email', ANONIMO)

    await usuario.type(await screen.findByLabelText('E-mail'), 'ana@email.com')
    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão')
  })
})
