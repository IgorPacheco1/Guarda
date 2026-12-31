import { fireEvent, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResumoMensal } from '../api/tipos.ts'
import { guardarCopia } from '../offline/copia.ts'
import {
  CATEGORIA_DO_SALARIO,
  COPIA_VAZIA,
  MERCADO,
  respostasPadrao,
  resumo,
  resumoMensal,
  transacao,
} from '../testes/dados.ts'
import { semRepetidos } from '../testes/pedidos.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const SEIS_MESES = resumoMensal([
  ['2026-07', 0, 0],
  ['2026-08', 0, 0],
  ['2026-09', 0, 0],
  ['2026-10', 3000, 1000],
  ['2026-11', 3000, 2000],
  ['2026-12', 3000, 500],
])

const DO_MERCADO = {
  id: MERCADO.id,
  nome: 'Mercado',
  icone: MERCADO.icone,
  cor: MERCADO.cor,
  total: 3500,
  quantidade: 12,
  percentual: 100,
}

/** Responde os totais por mês e as categorias, e guarda os períodos pedidos. */
function combinar(mensal: ResumoMensal) {
  const mensais: string[] = []
  const porCategoria: string[] = []
  const periodo = (request: Request) => {
    const p = new URL(request.url).searchParams
    return `${p.get('de')}..${p.get('ate')}`
  }
  servidor.use(
    http.get(`${API}/resumo/mensal`, ({ request }) => {
      mensais.push(periodo(request))
      return HttpResponse.json(mensal)
    }),
    http.get(`${API}/resumo`, ({ request }) => {
      porCategoria.push(periodo(request))
      return HttpResponse.json(
        resumo({ de: mensal.de, ate: mensal.ate, despesas: [DO_MERCADO] }),
      )
    }),
  )
  return { mensais, porCategoria }
}

describe('Visão geral (#399)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 10, 14, 0)) // 10/12/2026
    servidor.use(...respostasPadrao())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('abre em 6 meses, com os totais, a média e o mês mais caro', async () => {
    const { mensais, porCategoria } = combinar(SEIS_MESES)
    renderizarApp('/visao-geral')

    const totais = await screen.findByRole('region', {
      name: 'Totais do período',
    })
    expect(totais).toHaveTextContent('Sobrou nos últimos 6 meses')
    expect(totais).toHaveTextContent('R$ 5.500,00')
    expect(totais).toHaveTextContent('RecebeuR$ 9.000,00')
    expect(totais).toHaveTextContent('GastouR$ 3.500,00')
    expect(totais).toHaveTextContent(
      'Você gasta R$ 1.500,00 por mês, em média, sem contar dezembro, que ainda não acabou.',
    )
    expect(totais).toHaveTextContent('O mês mais caro foi novembro de 2026.')
    await screen.findByRole('link', { name: /Mercado/ })
    expect(semRepetidos(mensais)).toEqual(['2026-07-01..2026-12-31'])
    expect(semRepetidos(porCategoria)).toEqual(['2026-07-01..2026-12-31'])
  })

  it('"Tudo" pede sem a data inicial, e as categorias usam a que a API escolheu', async () => {
    const { mensais, porCategoria } = combinar(
      resumoMensal([
        ['2026-10', 3000, 1000],
        ['2026-11', 3000, 2000],
        ['2026-12', 3000, 500],
      ]),
    )
    const { usuario, roteador } = renderizarApp('/visao-geral?p=ano')
    await screen.findByRole('region', { name: 'Totais do período' })
    await usuario.click(screen.getByRole('button', { name: 'Tudo' }))

    expect(
      await screen.findByText('Sobrou desde outubro de 2026'),
    ).toBeInTheDocument()
    expect(roteador.state.location.search).toBe('?p=tudo')
    expect(screen.getByRole('button', { name: 'Tudo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await screen.findByRole('link', { name: /Mercado/ })
    expect(semRepetidos(mensais)).toEqual([
      '2026-01-01..2026-12-31',
      'null..2026-12-31',
    ])
    expect(porCategoria.at(-1)).toBe('2026-10-01..2026-12-31')
  })

  it('gastou mais do que recebeu: "Faltou", sem o sinal de menos', async () => {
    combinar(resumoMensal([['2026-12', 100, 350]]))
    renderizarApp('/visao-geral?p=ano')

    const totais = await screen.findByRole('region', {
      name: 'Totais do período',
    })
    expect(totais).toHaveTextContent('Faltou em 2026')
    expect(within(totais).getByText('R$ 250,00')).toBeInTheDocument()
    expect(totais).not.toHaveTextContent('em média')
    expect(totais).not.toHaveTextContent('mais caro')
  })

  it('o gráfico abre no mês atual e troca de mês pelo teclado e pelo toque', async () => {
    combinar(SEIS_MESES)
    renderizarApp('/visao-geral')
    const grafico = await screen.findByRole('slider', {
      name: 'Mês do gráfico',
    })
    expect(grafico).toHaveAttribute(
      'aria-valuetext',
      'Dezembro de 2026: recebeu R$\u00a03.000,00 e gastou R$\u00a0500,00',
    )

    fireEvent.keyDown(grafico, { key: 'ArrowLeft' })

    const secao = screen.getByRole('region', { name: 'Mês a mês' })
    expect(within(secao).getByText('Novembro de 2026')).toBeInTheDocument()

    vi.spyOn(grafico, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 300, 150),
    )
    fireEvent.click(grafico, { clientX: 160 }) // 6 meses de 50px: o quarto

    expect(within(secao).getByText('Outubro de 2026')).toBeInTheDocument()
  })

  it('cada categoria leva à Busca no mesmo período', async () => {
    combinar(SEIS_MESES)
    renderizarApp('/visao-geral')

    expect(
      await screen.findByRole('link', { name: /Mercado/ }),
    ).toHaveAttribute(
      'href',
      `/buscar?categoriaId=${MERCADO.id}&de=2026-07-01&ate=2026-12-31`,
    )
  })

  it('o botão do Mês abre a tela, e os valores escondidos continuam escondidos', async () => {
    combinar(SEIS_MESES)
    const { usuario, roteador } = renderizarApp('/mes')
    await usuario.click(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )
    await usuario.click(screen.getByRole('link', { name: 'Visão geral' }))

    expect(roteador.state.location.pathname).toBe('/visao-geral')
    const totais = await screen.findByRole('region', {
      name: 'Totais do período',
    })
    // "Saldo", e não "Sobrou": o rótulo também contaria.
    expect(totais).toHaveTextContent('Saldo nos últimos 6 meses')
    await screen.findByRole('link', { name: /Mercado/ })
    expect(document.body).not.toHaveTextContent(/R\$ \d/)
    expect(screen.getByRole('slider')).toHaveAttribute(
      'aria-valuetext',
      'Dezembro de 2026: valores escondidos',
    )

    await usuario.click(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )
    expect(totais).toHaveTextContent('Sobrou nos últimos 6 meses')
  })

  it('sem lançamentos no período, convida a lançar e mantém os períodos', async () => {
    combinar(resumoMensal([['2026-12', 0, 0]]))
    renderizarApp('/visao-geral?p=tudo')

    expect(
      await screen.findByText('Nenhum lançamento neste período'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Lançar agora' })).toHaveAttribute(
      'href',
      '/',
    )
    expect(screen.getByRole('button', { name: '6 meses' })).toBeInTheDocument()
  })

  it('se só as categorias falharem, os totais continuam e o "Tentar de novo" pede só elas', async () => {
    const { mensais } = combinar(SEIS_MESES)
    servidor.use(
      http.get(`${API}/resumo`, () =>
        HttpResponse.json({ detail: 'Erro inesperado.' }, { status: 500 }),
      ),
    )
    const { usuario } = renderizarApp('/visao-geral')
    const alerta = await screen.findByRole('alert')
    expect(screen.getByText('Sobrou nos últimos 6 meses')).toBeInTheDocument()
    const pedidosAntes = mensais.length

    servidor.use(
      http.get(`${API}/resumo`, () =>
        HttpResponse.json(resumo({ despesas: [DO_MERCADO] })),
      ),
    )
    await usuario.click(
      within(alerta).getByRole('button', { name: 'Tentar de novo' }),
    )

    expect(
      await screen.findByRole('link', { name: /Mercado/ }),
    ).toBeInTheDocument()
    expect(mensais).toHaveLength(pedidosAntes)
  })

  it('se os totais falharem, mostra o erro e tenta de novo', async () => {
    servidor.use(
      http.get(`${API}/resumo/mensal`, () =>
        HttpResponse.json({ detail: 'Erro inesperado.' }, { status: 500 }),
      ),
    )
    const { usuario } = renderizarApp('/visao-geral')
    await screen.findByRole('alert')

    combinar(SEIS_MESES)
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(
      await screen.findByText('Sobrou nos últimos 6 meses'),
    ).toBeInTheDocument()
  })
})

describe('Visão geral sem internet (#399, ADR-0041)', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 10, 14, 0))
    servidor.use(...respostasPadrao())
    servidor.use(
      http.get(`${API}/eu`, () => HttpResponse.error()),
      http.get(`${API}/eu/copia-offline`, () => HttpResponse.error()),
      http.get(`${API}/resumo`, () => HttpResponse.error()),
      http.get(`${API}/resumo/mensal`, () => HttpResponse.error()),
    )
    await guardarCopia({
      ...COPIA_VAZIA,
      de: '2026-09-01', // uma cópia que começa no meio dos 6 meses
      transacoes: [
        transacao({
          id: 'a',
          data: '2026-10-05',
          valor: 1000,
          categoria: CATEGORIA_DO_SALARIO,
        }),
        transacao({ id: 'b', data: '2026-11-08', valor: 52.9 }),
        transacao({ id: 'c', data: '2026-12-08', valor: 47.1 }),
      ],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('soma o que está no aparelho e diz quais meses são', async () => {
    const { usuario } = renderizarApp('/visao-geral')

    const totais = await screen.findByRole('region', {
      name: 'Totais do período',
    })
    expect(totais).toHaveTextContent('R$ 900,00')
    expect(
      screen.getByText(
        'Sem internet, a soma olha só os lançamentos guardados neste aparelho: setembro a dezembro de 2026.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuemax', '4')
    expect(
      await screen.findByRole('link', { name: /Mercado/ }),
    ).toHaveTextContent('R$ 100,00')

    await usuario.click(screen.getByRole('button', { name: 'Tudo' }))
    expect(
      await screen.findByText('Sobrou desde outubro de 2026'),
    ).toBeInTheDocument()
  })
})
