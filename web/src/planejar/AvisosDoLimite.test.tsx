import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NovaTransacao } from '../api/tipos.ts'
import {
  MERCADO,
  orcamentoDoMercado,
  respostasPadrao,
  resumo,
  transacao,
} from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'
import { montarOrcamento } from './montarOrcamento.ts'

/** O Mercado com limite de R$ 600,00. Guarda os meses pedidos. */
function mercadoGastou(gasto: number) {
  const meses: string[] = []
  servidor.use(
    http.get(`${API}/orcamento/:mes`, ({ params }) => {
      meses.push(String(params.mes))
      return HttpResponse.json(orcamentoDoMercado(String(params.mes), gasto))
    }),
  )
  return meses
}

async function lancar(categoria = 'Mercado') {
  servidor.use(
    http.post(`${API}/transacoes`, async ({ request }) => {
      const corpo = (await request.json()) as NovaTransacao
      return HttpResponse.json(transacao({ id: corpo.id }), { status: 201 })
    }),
  )
  const tela = renderizarApp('/')
  const { usuario } = tela
  await usuario.click(await screen.findByRole('button', { name: categoria }))
  await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '4590')
  await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))
  return tela
}

describe('avisos do orçamento (#441)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 20, 14, 0)) // 20/01/2027
    servidor.use(...respostasPadrao())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('ao lançar', () => {
    it('mostra quanto resta na categoria', async () => {
      const meses = mercadoGastou(498)
      await lancar()

      const resta = await screen.findByText(/Perto do limite: restam/)
      expect(resta.closest('[role=status]')).toHaveTextContent(
        'Mercado Perto do limite: restam R$ 102,00 R$ 498,00 de R$ 600,00',
      )
      expect(new Set(meses)).toEqual(new Set(['2027-01']))
    })

    it('mostra quanto passou', async () => {
      mercadoGastou(630)
      await lancar()

      expect(
        await screen.findByText(/^Passou R\$\s30,00 do limite$/),
      ).toBeVisible()
    })

    /** O critério de aceite da #441. */
    it('a confirmação aparece na hora, sem esperar o valor que resta', async () => {
      let responder = () => {}
      servidor.use(
        http.get(`${API}/orcamento/:mes`, async ({ params }) => {
          await new Promise<void>((resolver) => {
            const antes = responder
            responder = () => {
              antes()
              resolver()
            }
          })
          return HttpResponse.json(orcamentoDoMercado(String(params.mes), 200))
        }),
      )
      await lancar()

      const titulo = await screen.findByRole('heading', {
        name: 'Despesa lançada',
      })
      await esperarFoco(titulo)
      expect(screen.getByRole('button', { name: 'Lançar outra' })).toBeEnabled()
      expect(screen.queryByText(/Restam/)).toBeNull()

      responder()
      expect(await screen.findByText(/^Restam/)).toBeVisible()
      await esperarFoco(titulo)
    })

    it('categoria sem limite, ou orçamento que não carrega: a confirmação é a de sempre', async () => {
      mercadoGastou(498)
      await lancar('Transporte')
      await screen.findByText(/Saldo de janeiro/)

      expect(screen.queryByText(/limite/)).toBeNull()
      expect(screen.queryByText('Mercado')).toBeNull()
    })
  })

  describe('no Mês', () => {
    it('avisa só das categorias a partir de 80%, com o link para Planejar', async () => {
      const linha = (nome: string, gasto: number) => ({
        ...MERCADO,
        id: nome,
        nome,
        limite: 100,
        gasto,
      })
      servidor.use(
        http.get(`${API}/orcamento/:mes`, ({ params }) =>
          HttpResponse.json(
            montarOrcamento(String(params.mes), [
              linha('Lazer', 130),
              linha('Mercado', 80),
              linha('Saúde', 90),
              linha('Roupas', 85),
              linha('Transporte', 79),
            ]),
          ),
        ),
      )
      renderizarApp('/mes')

      const bloco = await screen.findByRole('region', { name: 'Seus limites' })
      expect(
        within(bloco)
          .getAllByRole('listitem')
          .map((item) => item.textContent?.replace(/\s/g, ' ')),
      ).toEqual([
        'Lazer Passou R$ 30,00 do limite',
        'Saúde Perto do limite: restam R$ 10,00',
        'Roupas Perto do limite: restam R$ 15,00',
      ])
      expect(bloco).toHaveTextContent('Mais 1 categoria')
      expect(
        within(bloco).getByRole('link', { name: 'Ver todos os limites' }),
      ).toHaveAttribute('href', '/planejar?m=2027-01')
      expect(await violacoesDeAcessibilidade()).toEqual([])
    })

    it('dentro do limite, não aparece nada', async () => {
      const meses = mercadoGastou(100)
      renderizarApp('/mes')
      await screen.findByText(/^Nenhum lançamento em/)
      await vi.waitFor(() => expect(meses).not.toEqual([]))

      expect(screen.queryByRole('region', { name: 'Seus limites' })).toBeNull()
    })

    it('num mês que já acabou, nem pergunta', async () => {
      const meses = mercadoGastou(630)
      renderizarApp('/mes?m=2026-12')
      await screen.findByText(/^Nenhum lançamento em/)

      expect(meses).toEqual([])
    })
  })

  it('em Categorias, a barra passa a ser a do limite', async () => {
    mercadoGastou(498)
    servidor.use(
      http.get(`${API}/resumo`, () =>
        HttpResponse.json(
          resumo({
            despesas: [
              {
                id: MERCADO.id,
                nome: 'Mercado',
                icone: MERCADO.icone,
                cor: MERCADO.cor,
                total: 498,
                quantidade: 2,
                percentual: 100,
              },
            ],
          }),
        ),
      ),
    )
    renderizarApp('/categorias')

    const situacao = await screen.findByText(/Perto do limite: restam/)
    const mercado = screen.getByRole('link', { name: /^Mercado/ })
    expect(mercado).toContainElement(situacao)
    expect(mercado.querySelector('rect')).toHaveAttribute('width', '83%')
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })
})
