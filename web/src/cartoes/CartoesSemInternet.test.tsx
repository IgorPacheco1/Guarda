import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  apagarBancoDosTestes,
  guardarCategorias,
  guardarNaFila,
  lerFila,
} from '../fila/banco.ts'
import { apagarCopia, guardarCopia, lerCartoes } from '../offline/copia.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import {
  cartao,
  CATEGORIAS,
  COPIA_VAZIA,
  fatura,
  MERCADO,
  respostasPadrao,
  sessaoPadrao,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ID = cartao().id

/** Hoje, nos testes: quinta, 31/12/2026, em modo avião e com a cópia no aparelho. */
beforeEach(async () => {
  await apagarBancoDosTestes()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 31, 10, 0))
  await guardarCategorias(CATEGORIAS)
  await guardarCopia({
    ...COPIA_VAZIA,
    cartoes: [cartao()],
    faturas: [fatura()],
  })
  servidor.use(http.all(`${API}/*`, () => HttpResponse.error()))
})
afterEach(() => vi.useRealTimers())

describe('cartões sem internet (#411)', () => {
  it('a tela Cartões mostra os da cópia, só para ver', async () => {
    renderizarApp('/cartoes')

    expect(
      await screen.findByRole('link', { name: 'Roxinho' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Fechada, vence 05/01')).toBeInTheDocument()
    expect(screen.getByText(/^Sem internet · dados de/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Novo cartão' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Editar Roxinho' })).toBeNull()
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('a fatura abre com as compras, sem marcar como paga, e lançar continua', async () => {
    const { usuario } = renderizarApp(`/cartoes/${ID}?fatura=2027-01`)

    expect(await screen.findByText('Supermercado')).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: 'Resumo da fatura' }),
    ).toHaveTextContent('R$ 570,20')
    expect(
      screen.queryByRole('button', { name: 'Marcar como paga' }),
    ).toBeNull()
    expect(screen.queryByRole('link', { name: 'Editar cartão' })).toBeNull()
    expect(
      screen.queryByRole('link', { name: 'Importar esta fatura' }),
    ).toBeNull()
    expect(
      screen.getByRole('link', { name: 'Lançar compra neste cartão' }),
    ).toBeInTheDocument()
    expect(await violacoesDeAcessibilidade()).toEqual([])

    // A cópia vai até a fatura de março de 2027.
    for (let i = 0; i < 3; i++) {
      await usuario.click(
        screen.getByRole('button', { name: 'Próxima fatura' }),
      )
    }
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'esta fatura não está guardada no aparelho',
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Roxinho',
    )
  })

  it('o Mês mostra o cartão, e a compra que espera envio com a parcela', async () => {
    await guardarNaFila(
      {
        id: 'tenis',
        valor: 100,
        data: '2026-12-31',
        categoriaId: MERCADO.id,
        descricao: 'Tênis',
      },
      { cartaoId: ID, apelido: 'Roxinho', cor: 'roxo', parcelas: 3 },
    )
    renderizarApp('/mes')

    const bloco = (
      await screen.findByRole('heading', { name: 'Cartões' })
    ).closest('section')!
    expect(bloco).toHaveTextContent('Fechada, vence 05/01')
    const item = (await screen.findByText('Aguardando envio')).closest('li')!
    expect(item).toHaveTextContent('Tênis')
    expect(within(item).getByText('Roxinho · 1 de 3')).toBeInTheDocument()
    expect(item).toHaveTextContent('33,34')
  })

  it('o Lançar oferece o cartão da cópia, e a conexão que volta envia uma vez só', async () => {
    const { usuario } = renderizarApp('/')
    await usuario.click(await screen.findByRole('button', { name: 'Roxinho' }))
    await usuario.click(screen.getByRole('button', { name: MERCADO.nome }))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '9000')
    await usuario.click(
      screen.getByRole('button', { name: 'Uma parcela a mais' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))
    await screen.findByText('Guardado no aparelho')

    const recebidas: unknown[] = []
    servidor.use(
      ...sessaoPadrao(),
      ...respostasPadrao(),
      http.post(`${API}/cartoes/${ID}/compras`, async ({ request }) => {
        recebidas.push(await request.json())
        return HttpResponse.json({}, { status: 201 })
      }),
    )
    window.dispatchEvent(new Event('online'))
    await waitFor(async () => expect(await lerFila()).toEqual([]))
    window.dispatchEvent(new Event('online'))

    expect(recebidas).toMatchObject([{ valor: 90, parcelas: 2 }])
  })

  it('apagar a cópia leva os cartões junto', async () => {
    expect(await lerCartoes()).toBeDefined()
    await apagarCopia()
    expect(await lerCartoes()).toBeUndefined()
  })
})
