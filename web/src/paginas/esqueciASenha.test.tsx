import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { respostasPadrao } from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ANONIMO = { situacao: 'anonimo' } as const

function responder(rota: string, status: number, corpo: object = {}) {
  const recebidos: unknown[] = []
  servidor.use(
    ...respostasPadrao(),
    http.get(`${API}/eu`, () => new HttpResponse(null, { status: 401 })),
    http.post(`${API}/auth/${rota}`, async ({ request }) => {
      recebidos.push(await request.json())
      return status === 204
        ? new HttpResponse(null, { status })
        : HttpResponse.json(corpo, { status })
    }),
  )
  return recebidos
}

describe('esqueci a senha (#365)', () => {
  it('da tela de entrar, leva o e-mail digitado e não afirma que a conta existe', async () => {
    const recebidos = responder('esqueci-a-senha', 204)
    const { usuario, roteador } = renderizarApp('/entrar', ANONIMO)
    await usuario.type(await screen.findByLabelText('E-mail'), ' ana@email.com')

    await usuario.click(screen.getByRole('link', { name: 'Esqueci a senha' }))
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@email.com')
    // O e-mail não vai para o endereço, que fica no histórico do navegador.
    expect(roteador.state.location.search).toBe('')
    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))

    expect(await screen.findByText(/Se houver uma conta com/)).toBeVisible()
    expect(recebidos).toEqual([{ email: 'ana@email.com' }])
    expect(
      screen.getByRole('button', { name: 'Enviar outro link' }),
    ).toBeEnabled()
  })

  it('confere o e-mail antes de enviar', async () => {
    const recebidos = responder('esqueci-a-senha', 204)
    const { usuario } = renderizarApp('/esqueci-a-senha', ANONIMO)

    await usuario.click(
      await screen.findByRole('button', { name: 'Enviar link' }),
    )

    expect(screen.getByText('Informe o e-mail.')).toBeInTheDocument()
    expect(recebidos).toEqual([])
  })

  it('com pedidos demais, mostra quanto esperar (429)', async () => {
    responder('esqueci-a-senha', 429, {
      detail: 'Tente de novo em 42 minutos.',
    })
    const { usuario } = renderizarApp('/esqueci-a-senha', ANONIMO)

    await usuario.type(await screen.findByLabelText('E-mail'), 'ana@email.com')
    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('42 minutos')
  })

  it('na demonstração, que não manda e-mail, o link não aparece', async () => {
    vi.stubEnv('MODE', 'demonstracao')
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })
    responder('esqueci-a-senha', 204)
    renderizarApp('/entrar', ANONIMO)

    await screen.findByRole('heading', { level: 1, name: 'Entrar' })
    expect(screen.queryByRole('link', { name: 'Esqueci a senha' })).toBeNull()
  })
})

describe('criar a senha nova pelo link (#365)', () => {
  type Usuario = ReturnType<typeof renderizarApp>['usuario']

  async function preencher(usuario: Usuario, senha: string, repetida = senha) {
    await usuario.type(await screen.findByLabelText('Nova senha'), senha)
    await usuario.type(screen.getByLabelText('Repita a nova senha'), repetida)
    await usuario.click(screen.getByRole('button', { name: 'Trocar senha' }))
  }

  it('troca a senha e convida a entrar', async () => {
    const recebidos = responder('nova-senha', 204)
    const { usuario, roteador } = renderizarApp('/nova-senha#o-token', ANONIMO)

    await preencher(usuario, 'uma senha longa')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Senha trocada' }),
    ).toBeInTheDocument()
    expect(recebidos).toEqual([
      { token: 'o-token', novaSenha: 'uma senha longa' },
    ])
    await usuario.click(screen.getByRole('link', { name: 'Entrar' }))
    expect(roteador.state.location.pathname).toBe('/entrar')
  })

  it('recusa senhas diferentes sem falar com o servidor', async () => {
    const recebidos = responder('nova-senha', 204)
    const { usuario } = renderizarApp('/nova-senha#o-token', ANONIMO)

    await preencher(usuario, 'uma senha longa', 'outra coisa')

    expect(screen.getByText('As senhas não são iguais.')).toBeInTheDocument()
    expect(recebidos).toEqual([])
  })

  it.each([
    [404, 'Link inválido'],
    [409, 'Link já usado'],
    [410, 'Link vencido'],
  ])('com %i mostra "%s" e leva a pedir outro', async (status, titulo) => {
    responder('nova-senha', status)
    const { usuario, roteador } = renderizarApp('/nova-senha#o-token', ANONIMO)

    await preencher(usuario, 'uma senha longa')

    expect(
      await screen.findByRole('heading', { level: 1, name: titulo }),
    ).toBeInTheDocument()
    await usuario.click(screen.getByRole('link', { name: 'Pedir outro link' }))
    expect(roteador.state.location.pathname).toBe('/esqueci-a-senha')
  })

  it('mostra no campo o erro do servidor, e o link continua valendo', async () => {
    responder('nova-senha', 400, {
      erros: [{ campo: 'novaSenha', mensagem: 'A senha é grande demais.' }],
    })
    const { usuario } = renderizarApp('/nova-senha#o-token', ANONIMO)

    await preencher(usuario, 'uma senha longa')

    expect(
      await screen.findByText('A senha é grande demais.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trocar senha' })).toBeEnabled()
  })

  it('sem token no endereço, avisa logo', async () => {
    responder('nova-senha', 204)
    renderizarApp('/nova-senha', ANONIMO)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Link inválido' }),
    ).toBeInTheDocument()
  })
})
