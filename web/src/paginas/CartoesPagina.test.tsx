import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Cartao, CartaoEnviado } from '../api/tipos.ts'
import { MENSAGEM_SEM_CONEXAO } from '../cartoes/conexao.ts'
import { salvarEsconderValores } from '../preferencias/esconderValores.ts'
import { cartao, respostasPadrao } from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ID = cartao().id

/** Hoje, nos testes: terça, 29/12/2026. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 29, 10, 0))
  servidor.use(...respostasPadrao())
})
afterEach(() => vi.useRealTimers())

function responderCartoes(...cartoes: Cartao[]) {
  servidor.use(http.get(`${API}/cartoes`, () => HttpResponse.json(cartoes)))
}

function responderCartao(dados: Partial<Cartao> = {}) {
  servidor.use(
    http.get(`${API}/cartoes/${ID}`, () => HttpResponse.json(cartao(dados))),
  )
}

const LOJA = cartao({
  id: 'loja',
  apelido: 'Cartão da loja',
  limite: null,
  limiteUsado: 128.4,
  faturaAPagar: null,
  faturaAberta: {
    mes: '2027-01',
    fechamento: '2027-01-10',
    vencimento: '2027-01-17',
    total: 128.4,
    situacao: 'ABERTA',
  },
})

describe('tela Cartões (#406)', () => {
  it('a Conta leva aos Cartões', async () => {
    responderCartoes()
    const { usuario, roteador } = renderizarApp('/conta')

    await usuario.click(
      screen.getByRole('link', { name: /^Cartões de crédito/ }),
    )

    expect(roteador.state.location.pathname).toBe('/cartoes')
    expect(await screen.findByText('Nenhum cartão ainda')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Novo cartão' })).toHaveAttribute(
      'href',
      '/cartoes/novo',
    )
  })

  it('mostra o total do mês e cada cartão com a fatura e o limite', async () => {
    responderCartoes(LOJA, cartao())
    renderizarApp('/cartoes')

    const roxinho = await screen.findByRole('article', { name: 'Roxinho' })
    expect(
      screen.getByText('Faturas que vencem em janeiro').nextSibling,
    ).toHaveTextContent('R$ 698,60')
    expect(
      within(roxinho).getByText('Fechada, vence 05/01').nextSibling,
    ).toHaveTextContent('R$ 570,20')
    expect(
      within(roxinho).getByText('Próxima, até agora').nextSibling,
    ).toHaveTextContent('R$ 241,70')
    expect(roxinho).toHaveTextContent('Usou R$ 811,90 de R$ 3.000,00 do limite')
    expect(
      within(roxinho).getByRole('link', { name: 'Editar Roxinho' }),
    ).toHaveAttribute('href', `/cartoes/${ID}/editar`)

    const loja = screen.getByRole('article', { name: 'Cartão da loja' })
    expect(
      within(loja).getByText('Aberta, fecha 10/01 e vence 17/01').nextSibling,
    ).toHaveTextContent('R$ 128,40')
    expect(loja).not.toHaveTextContent('limite')
  })

  it('avisa quando passou do limite', async () => {
    responderCartoes(cartao({ limite: 500 }))
    renderizarApp('/cartoes')

    expect(await screen.findByRole('article')).toHaveTextContent(
      'do limite: passou do limite',
    )
  })

  it('os arquivados ficam separados, no fim', async () => {
    responderCartoes(
      cartao(),
      cartao({ id: 'x', apelido: 'Antigo', arquivado: true }),
    )
    renderizarApp('/cartoes')

    const titulo = await screen.findByRole('heading', { name: 'Arquivados' })
    const secao = within(titulo.closest('section')!)
    expect(secao.getAllByRole('article')).toHaveLength(1)
    expect(secao.getByRole('article', { name: 'Antigo' })).toBeInTheDocument()
  })

  it('com os valores escondidos, não mostra nenhum valor nem a barra do limite', async () => {
    salvarEsconderValores(true)
    responderCartoes(cartao({ limite: 500 }))
    const { usuario } = renderizarApp('/cartoes')

    const article = await screen.findByRole('article')
    expect(document.body).not.toHaveTextContent(/R\$ \d/)
    expect(article).not.toHaveTextContent('passou')
    expect(article.querySelector('rect')).toBeNull()

    await usuario.click(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )
    expect(article).toHaveTextContent('R$ 570,20')
  })

  it('sem conexão, explica e busca de novo', async () => {
    servidor.use(http.get(`${API}/cartoes`, () => HttpResponse.error()))
    const { usuario } = renderizarApp('/cartoes')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      MENSAGEM_SEM_CONEXAO,
    )

    responderCartoes(cartao())
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(await screen.findByRole('article')).toBeInTheDocument()
  })
})

describe('novo cartão (#406)', () => {
  it('cadastra com o apelido e as duas datas, mostrando o exemplo da fatura', async () => {
    let enviado: CartaoEnviado | undefined
    servidor.use(
      http.post(`${API}/cartoes`, async ({ request }) => {
        enviado = (await request.json()) as CartaoEnviado
        return HttpResponse.json(cartao(), { status: 201 })
      }),
    )
    responderCartoes(cartao())
    const { usuario, roteador } = renderizarApp('/cartoes/novo')

    expect(
      screen.getByText(
        /nunca pede o número do cartão, a validade nem o código/,
      ),
    ).toBeInTheDocument()
    await usuario.type(screen.getByLabelText('Apelido do cartão'), ' Roxinho ')
    await usuario.type(screen.getByLabelText('Fecha no dia'), '28')
    await usuario.type(screen.getByLabelText('Vence no dia'), '5')
    expect(
      screen.getByText(
        /Uma compra feita hoje, 29\/12, entra na fatura que vence em 05\/02\./,
      ),
    ).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Salvar cartão' }))

    expect(await screen.findByText('Cartão criado.')).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/cartoes')
    expect(enviado).toEqual({
      apelido: 'Roxinho',
      cor: 'roxo',
      diaFechamento: 28,
      diaVencimento: 5,
      nasProximasContas: true,
    })
  })

  it('manda a cor, o limite e a escolha das próximas contas', async () => {
    let enviado: CartaoEnviado | undefined
    servidor.use(
      http.post(`${API}/cartoes`, async ({ request }) => {
        enviado = (await request.json()) as CartaoEnviado
        return HttpResponse.json(cartao(), { status: 201 })
      }),
    )
    responderCartoes()
    const { usuario } = renderizarApp('/cartoes/novo')

    await usuario.type(screen.getByLabelText('Apelido do cartão'), 'Loja')
    await usuario.click(screen.getByRole('button', { name: 'Ciano' }))
    await usuario.type(screen.getByLabelText('Fecha no dia'), '10')
    await usuario.type(screen.getByLabelText('Vence no dia'), '17')
    const limite = screen.getByLabelText(/^Limite/)
    await usuario.type(limite, '150000')
    expect(limite).toHaveValue('R$ 1.500,00')
    await usuario.click(screen.getByRole('checkbox'))
    await usuario.click(screen.getByRole('button', { name: 'Salvar cartão' }))

    await waitFor(() =>
      expect(enviado).toMatchObject({
        cor: 'ciano',
        limite: 1500,
        nasProximasContas: false,
      }),
    )
  })

  it('o número do cartão no apelido nem sai do aparelho', async () => {
    let pedidos = 0
    servidor.use(
      http.post(`${API}/cartoes`, () => {
        pedidos++
        return HttpResponse.json(cartao(), { status: 201 })
      }),
    )
    const { usuario } = renderizarApp('/cartoes/novo')

    await usuario.type(
      screen.getByLabelText('Apelido do cartão'),
      '4111 1111 1111 1111',
    )
    await usuario.type(screen.getByLabelText('Fecha no dia'), '40')
    await usuario.click(screen.getByRole('button', { name: 'Salvar cartão' }))

    expect(
      screen.getByLabelText('Apelido do cartão'),
    ).toHaveAccessibleDescription(/Isso parece o número do cartão/)
    expect(screen.getByLabelText('Fecha no dia')).toHaveAccessibleDescription(
      /de 1 a 31/,
    )
    expect(screen.getByLabelText('Vence no dia')).toBeInvalid()
    expect(pedidos).toBe(0)
  })

  it('mostra no campo o erro que a API devolver', async () => {
    servidor.use(
      http.post(`${API}/cartoes`, () =>
        HttpResponse.json(
          {
            status: 400,
            title: 'Dados inválidos',
            detail: 'Um ou mais campos estão inválidos.',
            erros: [{ campo: 'apelido', mensagem: 'Recusado pela API.' }],
          },
          { status: 400 },
        ),
      ),
    )
    const { usuario } = renderizarApp('/cartoes/novo')
    await usuario.type(screen.getByLabelText('Apelido do cartão'), 'Roxinho')
    await usuario.type(screen.getByLabelText('Fecha no dia'), '28')
    await usuario.type(screen.getByLabelText('Vence no dia'), '5')
    await usuario.click(screen.getByRole('button', { name: 'Salvar cartão' }))

    expect(await screen.findByText('Recusado pela API.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar cartão' })).toBeEnabled()
  })
})

describe('editar cartão (#406)', () => {
  it('abre preenchido, salva e avisa que as datas só valem para as próximas compras', async () => {
    let enviado: CartaoEnviado | undefined
    responderCartao()
    responderCartoes(cartao())
    servidor.use(
      http.put(`${API}/cartoes/${ID}`, async ({ request }) => {
        enviado = (await request.json()) as CartaoEnviado
        return HttpResponse.json(cartao())
      }),
    )
    const { usuario } = renderizarApp(`/cartoes/${ID}/editar`)

    const apelido = await screen.findByLabelText('Apelido do cartão')
    expect(apelido).toHaveValue('Roxinho')
    expect(screen.getByLabelText(/^Limite/)).toHaveValue('R$ 3.000,00')
    expect(screen.getByRole('button', { name: 'Roxo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      screen.getByText(/Mudar as datas só vale para as próximas compras\./),
    ).toBeInTheDocument()
    await usuario.clear(screen.getByLabelText(/^Limite/))
    await usuario.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    )

    expect(await screen.findByText('Cartão salvo.')).toBeInTheDocument()
    expect(enviado).toMatchObject({ apelido: 'Roxinho', diaFechamento: 28 })
    expect(enviado).not.toHaveProperty('limite')
  })

  it('com compras, só dá para arquivar, com confirmação', async () => {
    let arquivado: unknown
    responderCartao()
    responderCartoes(cartao({ arquivado: true }))
    servidor.use(
      http.put(`${API}/cartoes/${ID}/arquivado`, async ({ request }) => {
        arquivado = await request.json()
        return HttpResponse.json(cartao({ arquivado: true }))
      }),
    )
    const { usuario } = renderizarApp(`/cartoes/${ID}/editar`)

    await usuario.click(
      await screen.findByRole('button', { name: 'Arquivar cartão' }),
    )
    await esperarFoco(screen.getByRole('button', { name: 'Cancelar' }))
    expect(arquivado).toBeUndefined()
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(
      screen.queryByRole('button', { name: 'Excluir cartão' }),
    ).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Arquivar cartão' }))
    await usuario.click(screen.getByRole('button', { name: 'Arquivar' }))

    expect(await screen.findByText('Cartão arquivado.')).toBeInTheDocument()
    expect(arquivado).toEqual({ arquivado: true })
  })

  it('um arquivado volta com um toque', async () => {
    let arquivado: unknown
    responderCartao({ arquivado: true })
    responderCartoes(cartao())
    servidor.use(
      http.put(`${API}/cartoes/${ID}/arquivado`, async ({ request }) => {
        arquivado = await request.json()
        return HttpResponse.json(cartao())
      }),
    )
    const { usuario } = renderizarApp(`/cartoes/${ID}/editar`)

    await usuario.click(
      await screen.findByRole('button', { name: 'Trazer de volta' }),
    )

    expect(await screen.findByText('Cartão de volta.')).toBeInTheDocument()
    expect(arquivado).toEqual({ arquivado: false })
  })

  it('sem compras, exclui com confirmação; se a API recusar, mostra o motivo', async () => {
    responderCartao({ temCompras: false })
    servidor.use(
      http.delete(`${API}/cartoes/${ID}`, () =>
        HttpResponse.json(
          { status: 409, title: 'Cartão com compras', detail: 'Tem compras.' },
          { status: 409 },
        ),
      ),
    )
    const { usuario, roteador } = renderizarApp(`/cartoes/${ID}/editar`)

    await usuario.click(
      await screen.findByRole('button', { name: 'Excluir cartão' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Tem compras.')

    servidor.use(
      http.delete(
        `${API}/cartoes/${ID}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    )
    responderCartoes()
    await usuario.click(screen.getByRole('button', { name: 'Excluir cartão' }))
    await usuario.click(screen.getByRole('button', { name: 'Excluir' }))

    expect(await screen.findByText('Cartão excluído.')).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/cartoes')
  })

  it('cartão que não existe mais', async () => {
    servidor.use(
      http.get(`${API}/cartoes/${ID}`, () =>
        HttpResponse.json({ status: 404, detail: 'x' }, { status: 404 }),
      ),
    )
    renderizarApp(`/cartoes/${ID}/editar`)

    expect(await screen.findByText(/Cartão não encontrado/)).toBeInTheDocument()
  })
})
