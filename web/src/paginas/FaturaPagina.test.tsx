import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Fatura } from '../api/tipos.ts'
import { cartao, fatura, respostasPadrao } from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ID = cartao().id
const URL_DA_TELA = `/cartoes/${ID}`
const FATURA = `${API}/cartoes/${ID}/faturas`

/** Hoje, nos testes: quinta, 31/12/2026. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 31, 10, 0))
  servidor.use(
    ...respostasPadrao(),
    http.get(`${API}/cartoes/${ID}`, () => HttpResponse.json(cartao())),
  )
  responder(fatura())
})
afterEach(() => vi.useRealTimers())

/** A API devolve esta fatura, com o mês que a tela pedir. */
function responder(resposta: Fatura) {
  servidor.use(
    http.get(`${FATURA}/:mes`, ({ params }) =>
      HttpResponse.json({ ...resposta, mes: params.mes }),
    ),
  )
}

const resumo = () => screen.findByRole('region', { name: 'Resumo da fatura' })

describe('tela da fatura (#408)', () => {
  it('abre a que falta pagar, com as datas, o total e as compras', async () => {
    renderizarApp(URL_DA_TELA)

    expect(await resumo()).toHaveTextContent('Fechou 28/12, vence 05/01')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Roxinho' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Janeiro de 2027' }),
    ).toBeInTheDocument()
    expect(await resumo()).toHaveTextContent('R$ 570,20')
    expect(screen.getByRole('status')).toHaveTextContent('Fechada')

    const itens = within(
      screen.getByRole('region', { name: 'Compras' }),
    ).getAllByRole('link')
    expect(itens.map((i) => i.textContent.replace(/\s/g, ' '))).toEqual([
      'Supermercado23/12 · MercadoR$ 456,90',
      'Mercado06/12 · Parcela 2 de 3R$ 133,30',
      'Devolução05/12 · Estorno · Salário− R$ 20,00',
    ])
    expect(itens[0]).toHaveAttribute('href', '/lancamentos/supermercado')
  })

  it('sem nenhuma para pagar, abre a aberta, sem o botão de pagar', async () => {
    servidor.use(
      http.get(`${API}/cartoes/${ID}`, () =>
        HttpResponse.json(cartao({ faturaAPagar: null })),
      ),
    )
    responder(fatura({ situacao: 'ABERTA' }))
    renderizarApp(URL_DA_TELA)

    expect(
      await screen.findByRole('heading', { name: 'Fevereiro de 2027' }),
    ).toBeInTheDocument()
    expect(await resumo()).toHaveTextContent('Ainda pode receber compras')
    expect(
      screen.queryByRole('button', { name: 'Marcar como paga' }),
    ).not.toBeInTheDocument()
  })

  it('as setas passam de uma fatura para outra e guardam o mês no endereço', async () => {
    const { usuario, roteador } = renderizarApp(URL_DA_TELA)
    await resumo()

    await usuario.click(screen.getByRole('button', { name: 'Próxima fatura' }))
    expect(
      screen.getByRole('heading', { name: 'Fevereiro de 2027' }),
    ).toBeInTheDocument()
    expect(roteador.state.location.search).toBe('?fatura=2027-02')
    // O nome do cartão não some enquanto a outra fatura carrega.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Roxinho',
    )
    await resumo()
    await usuario.click(screen.getByRole('button', { name: 'Fatura anterior' }))
    await usuario.click(screen.getByRole('button', { name: 'Fatura anterior' }))
    expect(
      screen.getByRole('heading', { name: 'Dezembro de 2026' }),
    ).toBeInTheDocument()
    await resumo()
  })

  it('marca como paga com um toque e desfaz, com o foco no botão novo', async () => {
    let enviado: unknown
    const paga = fatura({
      situacao: 'PAGA',
      pagaEm: '2026-12-31',
      totalPago: 570.2,
    })
    servidor.use(
      http.put(`${FATURA}/2027-01/pagamento`, async ({ request }) => {
        enviado = await request.json()
        return HttpResponse.json(paga)
      }),
      http.delete(
        `${FATURA}/2027-01/pagamento`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    )
    const { usuario } = renderizarApp(URL_DA_TELA)
    expect(await resumo()).toHaveTextContent(
      'As compras já contaram como gasto.',
    )

    await usuario.click(
      screen.getByRole('button', { name: 'Marcar como paga' }),
    )
    const desfazer = await screen.findByRole('button', {
      name: 'Desfazer pagamento',
    })
    await esperarFoco(desfazer)
    expect(enviado).toEqual({ pagaEm: '2026-12-31' })
    expect(screen.getByRole('status')).toHaveTextContent('Paga')
    expect(await resumo()).toHaveTextContent('Nada mudou no seu saldo')
    expect(
      screen.queryByRole('button', { name: 'Marcar como paga' }),
    ).not.toBeInTheDocument()

    await usuario.click(desfazer)
    await esperarFoco(
      await screen.findByRole('button', { name: 'Marcar como paga' }),
    )
    expect(screen.getByRole('status')).toHaveTextContent('Fechada')
  })

  it('avisa que o total mudou depois de paga e deixa confirmar', async () => {
    const mudou = fatura({
      situacao: 'PAGA',
      pagaEm: '2026-12-30',
      totalPago: 500,
      mudouDepoisDePaga: true,
    })
    responder(mudou)
    let confirmou = false
    servidor.use(
      http.put(`${FATURA}/2027-01/pagamento`, () => {
        confirmou = true
        return HttpResponse.json({
          ...mudou,
          totalPago: 570.2,
          mudouDepoisDePaga: false,
        })
      }),
    )
    const { usuario } = renderizarApp(URL_DA_TELA)

    expect(await resumo()).toHaveTextContent(
      'O total mudou depois do pagamento: era R$ 500,00 e agora é R$ 570,20.',
    )
    await usuario.click(
      screen.getByRole('button', { name: 'Confirmar o total novo' }),
    )
    await waitFor(() =>
      expect(screen.queryByText(/O total mudou/)).not.toBeInTheDocument(),
    )
    expect(confirmou).toBe(true)
  })

  it('se marcar falhar, mostra o motivo e continua como estava', async () => {
    servidor.use(
      http.put(`${FATURA}/2027-01/pagamento`, () => HttpResponse.error()),
    )
    const { usuario } = renderizarApp(URL_DA_TELA)
    await usuario.click(
      await screen.findByRole('button', { name: 'Marcar como paga' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão')
    expect(
      screen.getByRole('button', { name: 'Marcar como paga' }),
    ).toBeEnabled()
  })

  it('fatura sem compras não tem o que pagar', async () => {
    responder(fatura({ total: 0, compras: [] }))
    renderizarApp(`${URL_DA_TELA}?fatura=2026-11`)

    expect(await resumo()).toHaveTextContent('Nada para pagar nesta fatura.')
    expect(screen.getByText('Nenhuma compra nesta fatura.')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Marcar como paga' }),
    ).not.toBeInTheDocument()
  })

  it('esconde os valores, também nas compras', async () => {
    const { usuario } = renderizarApp(URL_DA_TELA)
    await resumo()
    await usuario.click(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )

    expect(document.body).not.toHaveTextContent(/R\$ \d/)
  })

  it('tocar no cartão abre a fatura, e "Lançar compra" já traz o cartão', async () => {
    servidor.use(
      http.get(`${API}/cartoes`, () => HttpResponse.json([cartao()])),
    )
    const { usuario, roteador } = renderizarApp('/cartoes')
    await usuario.click(await screen.findByRole('link', { name: 'Roxinho' }))
    await resumo()
    expect(roteador.state.location.pathname).toBe(URL_DA_TELA)

    await usuario.click(
      screen.getByRole('link', { name: 'Lançar compra neste cartão' }),
    )
    expect(
      await screen.findByRole('button', { name: 'Roxinho' }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('cartão que não existe', async () => {
    servidor.use(
      http.get(`${API}/cartoes/${ID}`, () =>
        HttpResponse.json({ status: 404, detail: 'x' }, { status: 404 }),
      ),
    )
    renderizarApp(URL_DA_TELA)

    expect(await screen.findByText(/Cartão não encontrado/)).toBeInTheDocument()
  })
})
