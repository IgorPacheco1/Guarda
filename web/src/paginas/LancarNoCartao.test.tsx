import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  Compra,
  CompraEditada,
  NoCartao,
  NovaCompra,
  Transacao,
} from '../api/tipos.ts'
import { apagarBancoDosTestes, lerFila } from '../fila/banco.ts'
import { lerFormaDePagar } from '../preferencias/formaDePagar.ts'
import {
  cartao,
  pagina,
  respostasPadrao,
  resumoDe,
  MERCADO,
  TRANSPORTE,
  transacao,
} from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ROXINHO = cartao()
const LOJA = cartao({
  id: '00000000-0000-4000-8000-0000000000d2',
  apelido: 'Loja',
  cor: 'ciano',
  diaFechamento: 10,
  diaVencimento: 17,
})
const COMPRA = '00000000-0000-4000-8000-0000000000e1'

/** Hoje, nos testes: terça, 29/12/2026. */
beforeEach(async () => {
  await apagarBancoDosTestes()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 29, 10, 0))
  servidor.use(...respostasPadrao())
  responderCartoes(ROXINHO, LOJA)
})
afterEach(() => vi.useRealTimers())

function responderCartoes(...cartoes: ReturnType<typeof cartao>[]) {
  servidor.use(http.get(`${API}/cartoes`, () => HttpResponse.json(cartoes)))
}

function compra(dados: Partial<Compra> = {}): Compra {
  return {
    id: COMPRA,
    cartaoId: ROXINHO.id,
    valor: 100,
    data: '2026-12-29',
    descricao: 'Tênis',
    categoria: resumoDe(MERCADO),
    totalDeParcelas: 3,
    fatura: '2027-02',
    parcelas: [33.34, 33.33, 33.33].map((valor, i) => ({
      lancamentoId: i === 0 ? COMPRA : `parcela-${i + 1}`,
      numero: i + 1,
      valor,
      data: ['2026-12-29', '2027-01-29', '2027-02-28'][i],
      fatura: ['2027-02', '2027-03', '2027-04'][i],
    })),
    ...dados,
  }
}

function noCartao(dados: Partial<NoCartao> = {}): NoCartao {
  return {
    id: ROXINHO.id,
    apelido: 'Roxinho',
    cor: 'roxo',
    compraId: COMPRA,
    parcela: 2,
    totalDeParcelas: 3,
    fatura: '2027-03',
    ...dados,
  }
}

/** Guarda o que a tela mandou lançar, e responde como a API. */
function receberCompra(resposta: Compra = compra()) {
  const recebido: { cartaoId?: unknown; corpo?: NovaCompra } = {}
  servidor.use(
    http.post(`${API}/cartoes/:id/compras`, async ({ request, params }) => {
      recebido.cartaoId = params.id
      recebido.corpo = (await request.json()) as NovaCompra
      return HttpResponse.json(resposta, { status: 201 })
    }),
  )
  return recebido
}

const forma = (nome: string) => screen.findByRole('button', { name: nome })

describe('lançar no cartão (#407)', () => {
  it('sem cartão cadastrado, a tela é a de sempre', async () => {
    responderCartoes()
    renderizarApp('/')
    await forma('Mercado')

    expect(screen.queryByText('Como você pagou?')).not.toBeInTheDocument()
    expect(screen.queryByText('Em quantas vezes?')).not.toBeInTheDocument()
  })

  it('cartão arquivado não aparece para escolher', async () => {
    responderCartoes(ROXINHO, { ...LOJA, arquivado: true })
    renderizarApp('/')

    expect(await forma('Roxinho')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Loja' })).toBeNull()
  })

  it('começa fora do cartão, e assim lança como sempre', async () => {
    let enviado: unknown
    servidor.use(
      http.post(`${API}/transacoes`, async ({ request }) => {
        enviado = await request.json()
        return HttpResponse.json(transacao(), { status: 201 })
      }),
    )
    const { usuario } = renderizarApp('/')

    expect(await forma('Dinheiro, Pix ou débito')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await usuario.click(await forma('Mercado'))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '1290')
    await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))

    await screen.findByText('Despesa lançada')
    expect(enviado).toMatchObject({ valor: 12.9 })
  })

  it('lança em 3x, mostra a fatura e lembra o cartão', async () => {
    const recebido = receberCompra()
    const { usuario } = renderizarApp('/')

    await usuario.click(await forma('Roxinho'))
    await usuario.click(await forma('Mercado'))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '10000')
    expect(
      screen.getByText(
        'Entra na fatura que vence em 05/02 e conta como gasto de dezembro.',
      ),
    ).toBeInTheDocument()
    const mais = screen.getByRole('button', { name: 'Uma parcela a mais' })
    await usuario.click(mais)
    await usuario.click(mais)
    expect(screen.getByText('3x de R$ 33,33')).toBeInTheDocument()
    expect(
      screen.getByText(/A primeira é de R\$ 33,34 por causa dos centavos\./),
    ).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))

    await screen.findByText('Despesa lançada')
    expect(
      screen.getByText(
        'Roxinho, 3x de R$ 33,33. A primeira entra na fatura que vence em 05/02.',
      ),
    ).toBeInTheDocument()
    expect(recebido.cartaoId).toBe(ROXINHO.id)
    expect(recebido.corpo).toMatchObject({
      valor: 100,
      data: '2026-12-29',
      categoriaId: MERCADO.id,
      parcelas: 3,
    })
    expect(recebido.corpo!.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(lerFormaDePagar()).toBe(ROXINHO.id)

    // O próximo começa no mesmo cartão, à vista.
    await usuario.click(screen.getByRole('button', { name: 'Lançar outra' }))
    expect(await forma('Roxinho')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('À vista')).toBeInTheDocument()
  })

  it('o saldo da confirmação só desconta a primeira parcela', async () => {
    receberCompra()
    servidor.use(
      http.get(`${API}/saldo`, () =>
        HttpResponse.json({
          de: '2026-12-01',
          ate: '2026-12-31',
          receitas: 1000,
          despesas: 33.34,
          saldo: 966.66,
        }),
      ),
    )
    const { usuario } = renderizarApp('/')
    await usuario.click(await forma('Roxinho'))
    await usuario.click(await forma('Mercado'))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '10000')
    await usuario.click(
      screen.getByRole('button', { name: 'Uma parcela a mais' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))

    expect(await screen.findByRole('definition')).toHaveTextContent(
      'R$ 1.000,00',
    )
  })

  it('"Desfazer" apaga a compra inteira', async () => {
    const recebido = receberCompra()
    let excluida: unknown
    servidor.use(
      http.delete(`${API}/cartoes/compras/:id`, ({ params }) => {
        excluida = params.id
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { usuario } = renderizarApp('/')
    await usuario.click(await forma('Roxinho'))
    await usuario.click(await forma('Mercado'))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '10000')
    await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))
    await usuario.click(await forma('Desfazer'))

    expect(await screen.findByText('Lançamento desfeito.')).toBeInTheDocument()
    expect(excluida).toBe(recebido.corpo!.id)
  })

  it('valor pequeno demais para as parcelas não é enviado', async () => {
    const recebido = receberCompra()
    const { usuario } = renderizarApp('/')
    await usuario.click(await forma('Roxinho'))
    await usuario.click(await forma('Mercado'))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '1')
    await usuario.click(
      screen.getByRole('button', { name: 'Uma parcela a mais' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))

    expect(
      screen.getByText('O valor é pequeno demais para tantas parcelas.'),
    ).toBeInTheDocument()
    expect(recebido.corpo).toBeUndefined()
  })

  it('a receita começa fora do cartão, e o estorno vai à vista', async () => {
    const recebido = receberCompra(compra({ totalDeParcelas: 1 }))
    localStorage.setItem('guarda:forma-de-pagar', ROXINHO.id)
    const { usuario } = renderizarApp('/?tipo=receita')

    expect(await forma('Conta, Pix ou dinheiro')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await usuario.click(await forma('Estorno no Roxinho'))
    expect(screen.queryByText('Em quantas vezes?')).not.toBeInTheDocument()
    await usuario.click(await forma('Salário'))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '2000')
    await usuario.click(screen.getByRole('button', { name: 'Lançar receita' }))

    expect(await screen.findByText('Estorno lançado')).toBeInTheDocument()
    expect(recebido.corpo).toMatchObject({ valor: 20, parcelas: 1 })
  })

  it('sem conexão, guarda a compra no aparelho, e dá para desfazer (#411)', async () => {
    servidor.use(
      http.post(`${API}/cartoes/:id/compras`, () => HttpResponse.error()),
    )
    const { usuario } = renderizarApp('/')
    await usuario.click(await forma('Roxinho'))
    await usuario.click(await forma('Mercado'))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '10000')
    await usuario.click(
      screen.getByRole('button', { name: 'Uma parcela a mais' }),
    )
    await usuario.click(
      screen.getByRole('button', { name: 'Uma parcela a mais' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))

    expect(await screen.findByText('Guardado no aparelho')).toBeInTheDocument()
    expect(
      screen.getByText(/^Roxinho, 3x de .* na fatura que vence em 05\/02\.$/),
    ).toBeInTheDocument()
    expect((await lerFila())[0]).toMatchObject({
      corpo: { valor: 100, data: '2026-12-29' },
      compra: { cartaoId: ROXINHO.id, apelido: 'Roxinho', parcelas: 3 },
    })

    await usuario.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(await screen.findByText('Lançamento desfeito.')).toBeInTheDocument()
    expect(await lerFila()).toEqual([])
  })
})

describe('compra no cartão nas listas (#407)', () => {
  it('a lista do Mês mostra o cartão e a parcela', async () => {
    servidor.use(
      http.get(`${API}/transacoes`, () =>
        HttpResponse.json(
          pagina([
            transacao({ id: 'a', descricao: 'Tênis', cartao: noCartao() }),
            transacao({ id: 'b', descricao: 'feira', cartao: null }),
          ]),
        ),
      ),
    )
    renderizarApp('/mes')

    expect(
      await screen.findByRole('link', { name: /Tênis.*Roxinho · 2 de 3/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /feira/ })).not.toHaveTextContent(
      'Roxinho',
    )
  })

  it('a Busca filtra pelo cartão, só para quem tem', async () => {
    const pedidos: string[] = []
    servidor.use(
      http.get(`${API}/transacoes`, ({ request }) => {
        pedidos.push(new URL(request.url).searchParams.get('cartaoId') ?? '')
        return HttpResponse.json(pagina([]))
      }),
    )
    const { usuario, roteador } = renderizarApp('/buscar')
    await usuario.click(screen.getByRole('button', { name: 'Filtros' }))
    await usuario.selectOptions(
      await screen.findByLabelText('Cartão'),
      'Roxinho',
    )
    await usuario.click(screen.getByRole('button', { name: 'Aplicar' }))

    await waitFor(() => expect(pedidos.at(-1)).toBe(ROXINHO.id))
    expect(roteador.state.location.search).toContain(`cartaoId=${ROXINHO.id}`)
    expect(
      screen.getByRole('button', { name: 'Filtros (1 ativos)' }),
    ).toBeInTheDocument()
  })
})

describe('editar uma compra no cartão (#407)', () => {
  function abrir(lancamento: Partial<Transacao>, daCompra = compra()) {
    servidor.use(
      http.get(`${API}/transacoes/x`, () =>
        HttpResponse.json(transacao({ id: 'x', ...lancamento })),
      ),
      http.get(`${API}/cartoes/compras/${COMPRA}`, () =>
        HttpResponse.json(daCompra),
      ),
    )
    return renderizarApp('/lancamentos/x')
  }

  function receberEdicao() {
    const recebido: { corpo?: CompraEditada } = {}
    servidor.use(
      http.put(`${API}/cartoes/compras/${COMPRA}`, async ({ request }) => {
        recebido.corpo = (await request.json()) as CompraEditada
        return HttpResponse.json(compra())
      }),
    )
    return recebido
  }

  it('parcelada: pergunta, e começa em "Só esta parcela"', async () => {
    let enviado: unknown
    servidor.use(
      http.put(`${API}/transacoes/x`, async ({ request }) => {
        enviado = await request.json()
        return HttpResponse.json(transacao())
      }),
    )
    // Uma parcela a mais de 1 ano daqui: a data não mudou, então não é recusada.
    const { usuario } = abrir({
      valor: 33.33,
      data: '2028-01-29',
      cartao: noCartao(),
    })

    expect(
      await screen.findByRole('button', { name: 'Só esta parcela' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Roxinho · 2 de 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Receita' })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Excluir esta parcela' }),
    ).toBeInTheDocument()
    const valor = screen.getByLabelText('Valor')
    await usuario.clear(valor)
    await usuario.type(valor, '4000')
    await usuario.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    )

    await screen.findByText('Lançamento salvo.')
    expect(enviado).toMatchObject({ valor: 40, data: '2028-01-29' })
  })

  it('a compra inteira: muda o total, as parcelas e a fatura', async () => {
    const recebido = receberEdicao()
    const { usuario } = abrir({ cartao: noCartao() })

    await usuario.click(await forma('A compra inteira'))
    const total = await screen.findByLabelText('Valor total')
    expect(total).toHaveValue('100,00')
    await usuario.clear(total)
    await usuario.type(total, '9000')
    await usuario.click(
      screen.getByRole('button', { name: 'Uma parcela a menos' }),
    )
    const fatura = await screen.findByLabelText('Fatura da primeira parcela')
    expect(fatura).toHaveValue('2027-02')
    expect(
      within(fatura)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Vence em 05/01', 'Vence em 05/02', 'Vence em 05/03'])
    await usuario.selectOptions(fatura, '2027-01')
    await usuario.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    )

    await screen.findByText('Compra salva.')
    expect(recebido.corpo).toEqual({
      cartaoId: ROXINHO.id,
      valor: 90,
      data: '2026-12-29',
      descricao: 'Tênis',
      categoriaId: MERCADO.id,
      parcelas: 2,
      fatura: '2027-01',
    })
  })

  it('à vista: abre direto na compra, e trocar de cartão recalcula a fatura', async () => {
    const recebido = receberEdicao()
    const aVista = compra({
      valor: 50,
      totalDeParcelas: 1,
      categoria: resumoDe(TRANSPORTE),
      parcelas: [compra().parcelas[0]],
    })
    const { usuario } = abrir(
      { cartao: noCartao({ parcela: 1, totalDeParcelas: 1 }) },
      aVista,
    )

    expect(await screen.findByLabelText('Fatura')).toHaveValue('2027-02')
    expect(screen.queryByText('O que você quer mudar?')).not.toBeInTheDocument()
    await usuario.click(await forma('Loja'))
    expect(screen.getByLabelText('Fatura')).toHaveValue('2027-01')
    await usuario.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    )

    await screen.findByText('Compra salva.')
    expect(recebido.corpo).toMatchObject({
      cartaoId: LOJA.id,
      parcelas: 1,
      fatura: '2027-01',
    })
  })

  it('exclui a compra inteira, com confirmação', async () => {
    let excluida = false
    servidor.use(
      http.delete(`${API}/cartoes/compras/${COMPRA}`, () => {
        excluida = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { usuario } = abrir({ cartao: noCartao() })
    await usuario.click(await forma('A compra inteira'))
    await usuario.click(await forma('Excluir a compra inteira'))
    await esperarFoco(screen.getByRole('button', { name: 'Cancelar' }))
    expect(excluida).toBe(false)
    await usuario.click(screen.getByRole('button', { name: 'Excluir' }))

    await screen.findByText('Compra excluída.')
    expect(excluida).toBe(true)
  })

  it('mostra o erro da API que não tem campo na tela', async () => {
    servidor.use(
      http.put(`${API}/cartoes/compras/${COMPRA}`, () =>
        HttpResponse.json(
          {
            status: 400,
            title: 'Dados inválidos',
            detail: 'x',
            erros: [{ campo: 'fatura', mensagem: 'Escolha outra fatura.' }],
          },
          { status: 400 },
        ),
      ),
    )
    const { usuario } = abrir({ cartao: noCartao() })
    await usuario.click(await forma('A compra inteira'))
    await usuario.click(await forma('Salvar alterações'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Escolha outra fatura.',
    )
  })
})
