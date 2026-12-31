import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it } from 'vitest'
import { respostasPadrao } from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'
import { EMAIL_DE_CONTATO, VERSAO_DOS_DOCUMENTOS } from './contato.ts'

const ANONIMO = { situacao: 'anonimo' } as const

describe('política de privacidade e termos de uso (#367)', () => {
  beforeEach(() => servidor.use(...respostasPadrao()))

  function semSessao() {
    servidor.use(
      http.get(`${API}/eu`, () => new HttpResponse(null, { status: 401 })),
    )
  }

  it.each([
    ['/privacidade', 'Política de privacidade'],
    ['/termos', 'Termos de uso'],
  ])('%s abre sem login, com a data e o contato', async (endereco, titulo) => {
    semSessao()
    const { roteador } = renderizarApp(endereco, ANONIMO)

    expect(
      await screen.findByRole('heading', { level: 1, name: titulo }),
    ).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe(endereco)
    expect(
      screen.getByText(`Versão de ${VERSAO_DOS_DOCUMENTOS}`),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: EMAIL_DE_CONTATO })[0],
    ).toHaveAttribute('href', `mailto:${EMAIL_DE_CONTATO}`)
  })

  it('a política diz o que guarda do cartão e o que nunca pede (#412)', async () => {
    renderizarApp('/privacidade')
    await screen.findByRole('heading', { level: 1 })

    expect(document.body).toHaveTextContent(
      'Nunca pedimos nem guardamos o número, a validade ou o código do cartão, e o apelido',
    )
    expect(document.body).toHaveTextContent('quais faturas você marcou')
  })

  it('da tela de entrar, abre e volta', async () => {
    semSessao()
    const { usuario, roteador } = renderizarApp('/entrar', ANONIMO)

    await usuario.click(
      await screen.findByRole('link', { name: 'Privacidade' }),
    )
    expect(roteador.state.location.pathname).toBe('/privacidade')
    await usuario.click(screen.getByRole('link', { name: 'Voltar' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Entrar' }),
    ).toBeInTheDocument()
  })

  it('no cadastro, os links abrem em outra aba, para não perder o formulário', async () => {
    semSessao()
    renderizarApp('/criar-conta', ANONIMO)

    for (const [nome, endereco] of [
      ['Termos de uso', '/termos'],
      ['Política de privacidade', '/privacidade'],
    ]) {
      const link = await screen.findByRole('link', { name: nome })
      expect(link).toHaveAttribute('href', endereco)
      expect(link).toHaveAttribute('target', '_blank')
    }
  })

  it('na Conta, abre os termos e volta para a Conta', async () => {
    const { usuario, roteador } = renderizarApp('/conta')

    await usuario.click(
      await screen.findByRole('link', { name: 'Termos de uso' }),
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Termos de uso' }),
    ).toBeInTheDocument()
    await usuario.click(screen.getByRole('link', { name: 'Voltar' }))

    await screen.findByRole('heading', { level: 1, name: 'Conta' })
    expect(roteador.state.location.pathname).toBe('/conta')
  })

  it('aberta direto, "Voltar" leva ao começo do app', async () => {
    const { usuario, roteador } = renderizarApp('/termos')

    await usuario.click(await screen.findByRole('link', { name: 'Voltar' }))

    await screen.findByRole('heading', { level: 1, name: 'Lançar' })
    expect(roteador.state.location.pathname).toBe('/')
  })
})
