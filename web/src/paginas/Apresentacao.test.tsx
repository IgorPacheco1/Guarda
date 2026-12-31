import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  CHAVE_DA_APRESENTACAO,
  EDICAO_ATUAL,
  lerEdicaoVista,
  passosNovos,
} from '../apresentacao/edicoes.ts'
import { PASSOS } from '../apresentacao/passos.tsx'
import { apagarPreferencias } from '../preferencias/apagar.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import { respostasPadrao, USUARIO } from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

function titulo(nome: string) {
  return screen.findByRole('heading', { level: 1, name: nome })
}

describe('apresentação das funções (#433)', () => {
  beforeEach(() => {
    servidor.use(...respostasPadrao())
    localStorage.removeItem(CHAVE_DA_APRESENTACAO)
  })

  it('aparece uma vez, passo a passo, e abre o endereço pedido no fim', async () => {
    const { usuario, roteador } = renderizarApp('/mes')

    for (const [i, passo] of PASSOS.entries()) {
      const h1 = await titulo(passo.titulo)
      if (i > 0) await esperarFoco(h1)
      expect(
        screen.getByRole('img', { name: `Passo ${i + 1} de 5` }),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('img', { name: passo.descricaoDoExemplo }),
      ).toBeInTheDocument()
      if (i < PASSOS.length - 1)
        await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
    }
    expect(
      screen.queryByRole('button', { name: 'Pular' }),
    ).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Começar a usar' }))

    expect(
      await screen.findByRole('navigation', { name: /principal/i }),
    ).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/mes')
    expect(lerEdicaoVista()).toBe(EDICAO_ATUAL)
  })

  it('"Voltar" volta um passo', async () => {
    const { usuario } = renderizarApp('/')
    await titulo(PASSOS[0].titulo)
    expect(
      screen.queryByRole('button', { name: 'Voltar' }),
    ).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
    await titulo(PASSOS[1].titulo)
    await usuario.click(screen.getByRole('button', { name: 'Voltar' }))

    await titulo(PASSOS[0].titulo)
  })

  it('"Pular" abre o app e a apresentação não volta', async () => {
    const { usuario } = renderizarApp('/')
    await usuario.click(await screen.findByRole('button', { name: 'Pular' }))

    await titulo('Lançar')
    expect(lerEdicaoVista()).toBe(EDICAO_ATUAL)
  })

  it('quem não tem nome diz o nome antes', async () => {
    servidor.use(
      http.get(`${API}/eu`, () =>
        HttpResponse.json({ ...USUARIO, nome: null }),
      ),
    )
    renderizarApp('/', {
      situacao: 'logado',
      usuario: { ...USUARIO, nome: null },
      confirmada: true,
    })

    await titulo('Como podemos te chamar?')
  })

  it('sem login, a tela de entrar vem antes', async () => {
    servidor.use(
      http.get(`${API}/eu`, () => new HttpResponse(null, { status: 401 })),
    )
    renderizarApp('/', { situacao: 'anonimo' })

    await titulo('Entrar')
  })

  it('quem já viu recebe só os passos que entraram depois', () => {
    const passos = [{ edicao: 1 }, { edicao: 1 }, { edicao: 2 }]

    expect(passosNovos(passos, 0)).toEqual(passos)
    expect(passosNovos(passos, 1)).toEqual([{ edicao: 2 }])
    expect(passosNovos(passos, 2)).toEqual([])
  })

  it('todo passo é de uma edição que já existe, e a atual tem passo', () => {
    expect(Math.max(...PASSOS.map((passo) => passo.edicao))).toBe(EDICAO_ATUAL)
  })

  it('a marca de "já vi" sai do aparelho com as outras preferências', () => {
    localStorage.setItem(CHAVE_DA_APRESENTACAO, '1')
    apagarPreferencias()

    expect(lerEdicaoVista()).toBe(0)
  })

  it('não tem problema de acessibilidade', async () => {
    renderizarApp('/')
    await titulo(PASSOS[0].titulo)

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })
})

describe('O que o Guardá faz (#433)', () => {
  beforeEach(() => servidor.use(...respostasPadrao()))

  it('abre pela Conta e cada função leva para a tela dela', async () => {
    const { usuario, roteador } = renderizarApp('/conta')
    await usuario.click(
      await screen.findByRole('link', { name: /O que o Guardá faz/ }),
    )
    await titulo('O que o Guardá faz')

    const enderecos = within(screen.getByRole('main'))
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
    expect(enderecos).toEqual([
      '/conta',
      '/apresentacao',
      '/',
      '/mes',
      '/visao-geral',
      '/buscar',
      '/categorias',
      '/contas',
      '/cartoes',
      '/conta/importar',
      '/conta/aparelho',
      '/conta/exportar',
    ])
    expect(roteador.state.location.pathname).toBe('/conta/funcoes')
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('"Ver a apresentação" mostra todos os passos de novo e volta', async () => {
    const { usuario, roteador } = renderizarApp('/conta/funcoes')
    await usuario.click(
      await screen.findByRole('link', { name: 'Ver a apresentação' }),
    )
    await titulo(PASSOS[0].titulo)
    await usuario.click(screen.getByRole('button', { name: 'Pular' }))

    await titulo('O que o Guardá faz')
    expect(roteador.state.location.pathname).toBe('/conta/funcoes')
  })
})
