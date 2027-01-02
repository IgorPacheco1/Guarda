import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { montarOrcamento } from '../planejar/montarOrcamento.ts'
import {
  CATEGORIAS,
  MERCADO,
  respostasPadrao,
  resumo,
  TRANSPORTE,
} from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const GASTOS: Record<string, number> = {
  [MERCADO.id]: 498,
  [TRANSPORTE.id]: 30,
}

/** Uma API de mentira que guarda os limites, iguais em todos os meses. */
function comLimites(iniciais: Record<string, number> = {}) {
  const limites = { ...iniciais }
  const mudancas: string[] = []
  const orcamento = (mes: string) =>
    montarOrcamento(
      mes,
      CATEGORIAS.filter(({ id }) => id in limites).map(
        ({ id, nome, icone, cor }) => ({
          id,
          nome,
          icone,
          cor,
          limite: limites[id],
          gasto: GASTOS[id],
        }),
      ),
    )
  servidor.use(
    http.get(`${API}/orcamento/:mes`, ({ params }) =>
      HttpResponse.json(orcamento(String(params.mes))),
    ),
    http.put(
      `${API}/orcamento/:mes/categorias/:id`,
      async ({ request, params }) => {
        const { valor } = (await request.json()) as { valor: number }
        limites[String(params.id)] = valor
        mudancas.push(`${String(params.mes)} ${valor}`)
        return HttpResponse.json(orcamento(String(params.mes)))
      },
    ),
    http.delete(`${API}/orcamento/:mes/categorias/:id`, ({ params }) => {
      delete limites[String(params.id)]
      mudancas.push(`${String(params.mes)} tirou`)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return mudancas
}

const doOrcamento = () => screen.findByRole('region', { name: 'Orçamento' })

describe('Planejar: o orçamento do mês (#440)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 20, 14, 0)) // 20/01/2027
    servidor.use(...respostasPadrao())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('mostra o total e cada categoria, com a situação em texto', async () => {
    comLimites({ [MERCADO.id]: 600, [TRANSPORTE.id]: 20 })
    renderizarApp('/planejar')

    const secao = await doOrcamento()
    expect(await within(secao).findByText('Ainda dá para gastar')).toBeVisible()
    expect(secao).toHaveTextContent('Janeiro de 2027')
    expect(secao).toHaveTextContent('R$ 92,00')
    expect(secao).toHaveTextContent('R$ 528,00 de R$ 620,00')
    const linhas = within(secao).getAllByRole('listitem')
    expect(linhas[0]).toHaveTextContent(
      'Transporte R$ 30,00 de R$ 20,00 Passou R$ 10,00 do limite',
    )
    expect(linhas[1]).toHaveTextContent(
      'Mercado R$ 498,00 de R$ 600,00 Perto do limite: restam R$ 102,00',
    )
  })

  /** O critério de aceite da #440. */
  it('dá para definir o primeiro limite sem sair da tela', async () => {
    const mudancas = comLimites()
    servidor.use(
      http.get(`${API}/resumo`, ({ request }) => {
        const de = new URL(request.url).searchParams.get('de') ?? ''
        return HttpResponse.json(
          resumo({
            de,
            ate: de,
            despesas: [
              {
                id: MERCADO.id,
                nome: 'Mercado',
                icone: MERCADO.icone,
                cor: MERCADO.cor,
                total: de === '2026-12-01' ? 700 : 400,
                quantidade: 1,
                percentual: 100,
              },
            ],
          }),
        )
      }),
    )
    const { usuario, roteador } = renderizarApp('/planejar')
    await usuario.click(
      await screen.findByRole('button', { name: 'Definir um limite' }),
    )

    const folha = await screen.findByRole('dialog', { name: 'Novo limite' })
    expect(within(folha).queryByRole('button', { name: 'Salário' })).toBeNull()
    await usuario.click(
      await within(folha).findByRole('button', { name: 'Mercado' }),
    )

    const campo = screen.getByRole('textbox', {
      name: 'Quanto quer gastar por mês',
    })
    await esperarFoco(campo)
    const ajuda = await screen.findByRole('region', {
      name: 'Para ajudar: o que você gastou',
    })
    expect(ajuda).toHaveTextContent('DezembroR$ 700,00')
    expect(ajuda).toHaveTextContent('Média de R$ 500,00 por mês')
    await usuario.type(campo, '60000')
    await usuario.click(screen.getByRole('button', { name: 'Salvar limite' }))

    expect(
      await screen.findByText('Perto do limite: restam', { exact: false }),
    ).toBeVisible()
    expect(screen.getByText('Limite de Mercado salvo.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mudancas).toEqual(['2027-01 600'])
    expect(roteador.state.location.pathname).toBe('/planejar')
  })

  it('muda o limite, e recusa o valor zero antes de enviar', async () => {
    const mudancas = comLimites({ [MERCADO.id]: 600 })
    const { usuario } = renderizarApp('/planejar')
    await usuario.click(await screen.findByRole('button', { name: /^Mercado/ }))

    const campo = screen.getByRole('textbox', {
      name: 'Quanto quer gastar por mês',
    })
    expect(campo).toHaveValue('600,00')
    await usuario.clear(campo)
    await usuario.click(screen.getByRole('button', { name: 'Salvar limite' }))
    expect(
      screen.getByText('Informe um valor maior que zero.'),
    ).toBeInTheDocument()
    expect(mudancas).toEqual([])

    await usuario.type(campo, '70000')
    await usuario.click(screen.getByRole('button', { name: 'Salvar limite' }))

    await waitFor(() => expect(mudancas).toEqual(['2027-01 700']))
    expect(await doOrcamento()).toHaveTextContent('de R$ 700,00')
  })

  it('tira o limite, e "Desfazer" traz de volta com o mesmo valor', async () => {
    const mudancas = comLimites({ [MERCADO.id]: 600, [TRANSPORTE.id]: 200 })
    const { usuario } = renderizarApp('/planejar')
    await usuario.click(await screen.findByRole('button', { name: /^Mercado/ }))
    await usuario.click(screen.getByRole('button', { name: 'Tirar o limite' }))

    expect(await screen.findByText('Limite de Mercado tirado.')).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Mercado/ })).toBeNull(),
    )
    await esperarFoco(screen.getByRole('heading', { name: 'Orçamento' }))
    await usuario.click(screen.getByRole('button', { name: 'Desfazer' }))

    expect(
      await screen.findByRole('button', { name: /^Mercado/ }),
    ).toHaveTextContent('de R$ 600,00')
    expect(mudancas).toEqual(['2027-01 tirou', '2027-01 600'])
  })

  it('um mês que já acabou é só para ver, e a linha abre os lançamentos dele', async () => {
    comLimites({ [MERCADO.id]: 600 })
    const { usuario, roteador } = renderizarApp('/planejar')
    await screen.findByRole('button', { name: /^Mercado/ })
    await usuario.click(screen.getByRole('button', { name: 'Mês anterior' }))

    const linha = await screen.findByRole('link', { name: /^Mercado/ })
    expect(linha).toHaveTextContent('Sobraram R$ 102,00')
    expect(linha).toHaveAttribute(
      'href',
      `/buscar?categoriaId=${MERCADO.id}&de=2026-12-01&ate=2026-12-31`,
    )
    expect(screen.getByText('Sobrou do orçamento')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Novo limite' })).toBeNull()
    expect(roteador.state.location.search).toBe('?m=2026-12')
  })

  it('num mês passado sem limites, diz isso sem oferecer criar', async () => {
    comLimites()
    renderizarApp('/planejar?m=2026-11')

    expect(
      await screen.findByText('Você não tinha limites em novembro de 2026.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Definir um limite' }),
    ).toBeNull()
  })

  it('planeja até 12 meses à frente', async () => {
    comLimites({ [MERCADO.id]: 600 })
    renderizarApp('/planejar?m=2028-01')

    await screen.findByRole('button', { name: /^Mercado/ })
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeDisabled()
  })

  it('a lista do limite novo não repete quem já tem', async () => {
    comLimites({ [MERCADO.id]: 600 })
    const { usuario } = renderizarApp('/planejar')
    await usuario.click(
      await screen.findByRole('button', { name: 'Novo limite' }),
    )

    const lista = await screen.findByRole('list', {
      name: 'Categorias de despesa',
    })
    expect(
      within(lista)
        .getAllByRole('button')
        .map((botao) => botao.textContent),
    ).toEqual(['Transporte'])
  })

  it('sem conexão, a folha continua aberta com o valor digitado', async () => {
    comLimites({ [MERCADO.id]: 600 })
    servidor.use(
      http.put(`${API}/orcamento/:mes/categorias/:id`, () =>
        HttpResponse.error(),
      ),
    )
    const { usuario } = renderizarApp('/planejar')
    await usuario.click(await screen.findByRole('button', { name: /^Mercado/ }))
    await usuario.click(screen.getByRole('button', { name: 'Salvar limite' }))

    expect(
      await screen.findByText(
        'Sem conexão. Para mudar o limite, é preciso internet.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('textbox', { name: 'Quanto quer gastar por mês' }),
    ).toHaveValue('600,00')
  })

  it('se não carregar, dá para tentar de novo', async () => {
    servidor.use(
      http.get(`${API}/orcamento/:mes`, () =>
        HttpResponse.json(
          { status: 500, title: 'Erro', detail: 'Ocorreu um erro.' },
          { status: 500 },
        ),
      ),
    )
    const { usuario } = renderizarApp('/planejar')
    await screen.findByText('Ocorreu um erro.')
    comLimites({ [MERCADO.id]: 600 })
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(
      await screen.findByRole('button', { name: /^Mercado/ }),
    ).toBeInTheDocument()
  })

  it('abre pelo Mês, no mesmo mês, e os valores escondidos continuam escondidos', async () => {
    comLimites({ [MERCADO.id]: 600 })
    const { usuario, roteador } = renderizarApp('/mes?m=2027-02')
    await usuario.click(
      await screen.findByRole('button', { name: 'Esconder valores' }),
    )
    await usuario.click(screen.getByRole('link', { name: 'Planejar' }))

    const secao = await doOrcamento()
    await within(secao).findByRole('button', { name: /^Mercado/ })
    expect(roteador.state.location.search).toBe('?m=2027-02')
    expect(secao).not.toHaveTextContent('102,00')
    await usuario.click(
      within(secao).getByRole('button', { name: 'Esconder valores' }),
    )
    expect(secao).toHaveTextContent('102,00')
  })
})
