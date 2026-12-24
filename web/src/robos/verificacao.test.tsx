import { act, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { respostasPadrao } from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'
import type { OpcoesDoWidget, Turnstile } from './turnstile.ts'

const ANONIMO = { situacao: 'anonimo' } as const

/** Um Turnstile de mentira: o teste decide quando ele entrega a prova. */
function turnstileFalso() {
  const opcoes: OpcoesDoWidget[] = []
  const falso = {
    render: vi.fn<Turnstile['render']>((_lugar, opcoesDoWidget) => {
      opcoes.push(opcoesDoWidget)
      return `widget-${opcoes.length}`
    }),
    reset: vi.fn<Turnstile['reset']>(),
    remove: vi.fn<Turnstile['remove']>(),
  }
  window.turnstile = falso
  return { ...falso, atual: () => opcoes.at(-1)! }
}

describe('proteção contra robôs (#366)', () => {
  let provas: (string | null)[]

  beforeEach(() => {
    provas = []
    servidor.use(
      ...respostasPadrao(),
      http.get(`${API}/eu`, () => new HttpResponse(null, { status: 401 })),
      http.get(`${API}/auth/verificacao`, () =>
        HttpResponse.json({ chaveDoSite: 'chave-do-site' }),
      ),
      http.post(`${API}/auth/esqueci-a-senha`, ({ request }) => {
        provas.push(request.headers.get('X-Turnstile-Token'))
        return new HttpResponse(null, { status: 204 })
      }),
    )
  })
  afterEach(() => {
    delete window.turnstile
    document.head.querySelectorAll('script').forEach((script) => {
      script.remove()
    })
  })

  async function abrirEPreencher() {
    const { usuario } = renderizarApp('/esqueci-a-senha', ANONIMO)
    await usuario.type(await screen.findByLabelText('E-mail'), 'ana@email.com')
    return usuario
  }

  it('manda a prova no cabeçalho, e cada envio usa uma nova', async () => {
    const turnstile = turnstileFalso()
    const usuario = await abrirEPreencher()
    await waitFor(() => expect(turnstile.render).toHaveBeenCalled())
    expect(turnstile.atual()).toMatchObject({
      sitekey: 'chave-do-site',
      action: 'esqueci-a-senha',
      appearance: 'interaction-only',
    })
    act(() => turnstile.atual().callback('prova-1'))

    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))
    await screen.findByText(/Se houver uma conta/)
    turnstile.reset.mockImplementation(() =>
      turnstile.atual().callback('prova-2'),
    )
    await usuario.click(
      screen.getByRole('button', { name: 'Enviar outro link' }),
    )

    await waitFor(() => expect(provas).toEqual(['prova-1', 'prova-2']))
    expect(turnstile.reset).toHaveBeenCalledTimes(1)
  })

  it('se o Turnstile pedir um toque, explica e espera a pessoa', async () => {
    const turnstile = turnstileFalso()
    const usuario = await abrirEPreencher()
    await waitFor(() => expect(turnstile.render).toHaveBeenCalled())

    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))
    act(() => turnstile.atual()['before-interactive-callback']())
    expect(screen.getByText(/Confirme abaixo que você é/)).toBeInTheDocument()
    expect(provas).toEqual([])

    act(() => turnstile.atual().callback('prova-1'))

    expect(await screen.findByText(/Se houver uma conta/)).toBeInTheDocument()
    expect(screen.queryByText(/Confirme abaixo que você é/)).toBeNull()
    expect(provas).toEqual(['prova-1'])
  })

  it('uma prova que venceu não é usada', async () => {
    const turnstile = turnstileFalso()
    const usuario = await abrirEPreencher()
    await waitFor(() => expect(turnstile.render).toHaveBeenCalled())
    act(() => {
      turnstile.atual().callback('vencida')
      turnstile.atual()['expired-callback']()
    })

    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))
    act(() => turnstile.atual().callback('nova'))

    await waitFor(() => expect(provas).toEqual(['nova']))
  })

  it('com o script bloqueado, avisa sem enviar e deixa tentar de novo', async () => {
    const usuario = await abrirEPreencher()
    const script = await waitFor(() => {
      const achado = document.head.querySelector<HTMLScriptElement>(
        'script[src^="https://challenges.cloudflare.com/"]',
      )
      expect(achado).not.toBeNull()
      return achado!
    })

    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))
    act(() => script.dispatchEvent(new Event('error')) as unknown as void)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A verificação de segurança não carregou.',
    )
    expect(provas).toEqual([])

    const turnstile = turnstileFalso()
    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))
    await waitFor(() => expect(turnstile.render).toHaveBeenCalled())
    act(() => turnstile.atual().callback('prova-1'))
    await waitFor(() => expect(provas).toEqual(['prova-1']))
  })

  it('ao sair da tela, tira o widget', async () => {
    const turnstile = turnstileFalso()
    const usuario = await abrirEPreencher()
    await waitFor(() => expect(turnstile.render).toHaveBeenCalled())

    await usuario.click(screen.getByRole('link', { name: 'Entrar' }))

    expect(turnstile.remove).toHaveBeenCalledTimes(
      turnstile.render.mock.calls.length,
    )
  })

  it('no cadastro, também manda a prova', async () => {
    const turnstile = turnstileFalso()
    let prova: string | null = null
    servidor.use(
      http.post(`${API}/auth/cadastro`, ({ request }) => {
        prova = request.headers.get('X-Turnstile-Token')
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { usuario } = renderizarApp('/criar-conta', ANONIMO)
    await waitFor(() => expect(turnstile.render).toHaveBeenCalled())
    act(() => turnstile.atual().callback('prova-1'))
    await usuario.type(screen.getByLabelText('Seu nome'), 'Ana')
    await usuario.type(screen.getByLabelText('E-mail'), 'ana@email.com')
    await usuario.type(screen.getByLabelText('Senha'), 'uma senha longa')
    await usuario.type(
      screen.getByLabelText('Repita a senha'),
      'uma senha longa',
    )

    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))

    await screen.findByRole('heading', { name: 'Confira seu e-mail' })
    expect(prova).toBe('prova-1')
  })
})
