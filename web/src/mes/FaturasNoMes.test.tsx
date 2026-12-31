import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Cartao, FaturaDoPeriodo } from '../api/tipos.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import {
  cartao,
  fatura,
  faturaDoPeriodo,
  respostasPadrao,
  vencimento,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ID = cartao().id

/** Hoje, nos testes: segunda, 04/01/2027. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 4, 10, 0))
  servidor.use(
    ...respostasPadrao(),
    http.get(`${API}/cartoes/${ID}`, () => HttpResponse.json(cartao())),
    http.get(`${API}/cartoes/${ID}/faturas/:mes`, () =>
      HttpResponse.json(fatura()),
    ),
  )
})
afterEach(() => vi.useRealTimers())

function comCartoes(...cartoes: Cartao[]) {
  servidor.use(http.get(`${API}/cartoes`, () => HttpResponse.json(cartoes)))
}
function comFaturas(...faturas: FaturaDoPeriodo[]) {
  servidor.use(
    http.get(`${API}/cartoes/faturas`, () => HttpResponse.json(faturas)),
  )
}
const secao = async (nome: string) =>
  (await screen.findByRole('heading', { name: nome })).closest('section')!
const linhas = (onde: HTMLElement) =>
  within(onde)
    .getAllByRole('listitem')
    .map((l) => l.textContent.replace(/\s/g, ' '))

describe('bloco "Cartões" no Mês (#409)', () => {
  it('mostra os cartões em uso, o que falta pagar primeiro, e abre a fatura', async () => {
    comCartoes(
      cartao({ id: 'loja', apelido: 'Cartão da loja', faturaAPagar: null }),
      cartao(),
      cartao({ id: 'antigo', apelido: 'Antigo', arquivado: true }),
    )
    const { usuario, roteador } = renderizarApp('/mes')

    const bloco = await secao('Cartões')
    expect(linhas(bloco)).toEqual([
      'RoxinhoFechada, vence 05/01R$ 570,20',
      'Cartão da lojaAberta, fecha 28/01 e vence 05/02R$ 241,70',
    ])
    expect(
      within(bloco).getByRole('link', { name: 'Ver todos' }),
    ).toHaveAttribute('href', '/cartoes')
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(within(bloco).getByRole('link', { name: /^Roxinho/ }))
    await screen.findByRole('region', { name: 'Resumo da fatura' })
    expect(roteador.state.location.search).toBe('?fatura=2027-01')
    // "Voltar" leva de novo ao Mês, e não à lista de cartões.
    await usuario.click(screen.getByRole('link', { name: 'Voltar' }))
    expect(roteador.state.location.pathname).toBe('/mes')
  })

  it('sem cartão, não aparece', async () => {
    renderizarApp('/mes')
    await screen.findByText('Saldo do mês')
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Cartões' })).toBeNull(),
    )
  })

  it('em outro mês, não aparece', async () => {
    comCartoes(cartao())
    renderizarApp('/mes?m=2026-12')
    await screen.findByText('Saldo do mês')
    expect(screen.queryByRole('heading', { name: 'Cartões' })).toBeNull()
  })
})

describe('faturas nas próximas contas (#409)', () => {
  it('aparecem com o aviso do dia e "Ver fatura", nunca "Pagar"', async () => {
    let pagamentos = 0
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () =>
        HttpResponse.json([vencimento({ vencimento: '2027-01-10' })]),
      ),
      http.post(`${API}/contas/:id/pagamentos`, () => {
        pagamentos++
        return new HttpResponse(null, { status: 500 })
      }),
    )
    comFaturas(
      faturaDoPeriodo({
        mes: '2026-12',
        vencimento: '2026-12-05',
        total: 40,
        situacao: 'ATRASADA',
      }),
      faturaDoPeriodo(),
    )
    const { usuario, roteador } = renderizarApp('/mes')

    const contas = await secao('Próximas contas')
    expect(linhas(contas)).toEqual([
      'Fatura RoxinhoAtrasada há 30 dias− R$ 40,00Ver fatura',
      'Fatura RoxinhoVence amanhã− R$ 570,20Ver fatura',
      'InternetVence em 6 dias · 10/01− R$ 99,90Pagar',
    ])
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(
      within(contas).getAllByRole('link', { name: 'Ver fatura Roxinho' })[1],
    )
    expect(roteador.state.location.pathname).toBe(`/cartoes/${ID}`)
    expect(roteador.state.location.search).toBe('?fatura=2027-01')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(pagamentos).toBe(0)
  })

  it('depois de paga, some das próximas', async () => {
    comFaturas(faturaDoPeriodo({ situacao: 'PAGA', pagaEm: '2027-01-04' }))
    renderizarApp('/mes')
    await screen.findByText('Saldo do mês')
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Próximas contas' }),
      ).toBeNull(),
    )
  })

  it('na tela Contas: no total, na lista e no calendário, com link para a fatura', async () => {
    comFaturas(faturaDoPeriodo())
    const { usuario, roteador } = renderizarApp('/contas')

    const item = await screen.findByRole('link', { name: /^Fatura Roxinho/ })
    expect(item).toHaveTextContent('Amanhã')
    expect(
      screen.getByText('A pagar até 31/01').parentElement,
    ).toHaveTextContent('R$ 570,20')

    await usuario.click(screen.getByRole('button', { name: 'Calendário' }))
    await usuario.click(
      await screen.findByRole('button', {
        name: '5 de janeiro, 1 conta a pagar',
      }),
    )
    await usuario.click(
      screen.getByRole('link', { name: 'Ver fatura Roxinho' }),
    )
    expect(roteador.state.location.pathname).toBe(`/cartoes/${ID}`)
  })
})
