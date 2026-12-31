import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  ConfirmacaoDaImportacao,
  LinhaDaPrevia,
  PreviaDaImportacao,
} from '../api/tipos.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import {
  cartao,
  fatura,
  MERCADO,
  respostasPadrao,
  SALARIO,
} from '../testes/dados.ts'
import { lerFormulario, type CampoRecebido } from '../testes/formulario.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ID = cartao().id

function linha(dados: Partial<LinhaDaPrevia>): LinhaDaPrevia {
  return {
    data: '2026-12-10',
    valor: 10,
    tipo: 'DESPESA',
    categoriaSugerida: MERCADO,
    situacao: 'NOVO',
    parcela: 1,
    totalDeParcelas: 1,
    ...dados,
  }
}

const PREVIA: PreviaDaImportacao = {
  origem: 'Nubank, cartão',
  de: '2026-12-05',
  ate: '2026-12-12',
  deCartao: true,
  lancamentos: [
    linha({
      descricao: 'Mochila',
      valor: 60,
      parcela: 2,
      totalDeParcelas: 10,
    }),
    linha({
      descricao: 'Ifood',
      valor: 42.9,
      situacao: 'FORA_DO_CARTAO',
      parecido: {
        id: '00000000-0000-4000-8000-0000000000f1',
        data: '2026-12-10',
        valor: 42.9,
        descricao: 'Ifood',
        categoria: 'Mercado',
      },
    }),
    linha({
      descricao: 'Pagamento recebido',
      valor: 500,
      tipo: 'RECEITA',
      categoriaSugerida: SALARIO,
      situacao: 'PAGAMENTO_DA_FATURA',
    }),
  ],
}

let enviado: Map<string, CampoRecebido>

/** Hoje, nos testes: quinta, 31/12/2026. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 31, 10, 0))
  servidor.use(
    ...respostasPadrao(),
    http.get(`${API}/cartoes`, () =>
      HttpResponse.json([
        cartao(),
        cartao({ id: 'antigo', apelido: 'Antigo', arquivado: true }),
      ]),
    ),
    http.get(`${API}/cartoes/${ID}`, () => HttpResponse.json(cartao())),
    http.get(`${API}/cartoes/${ID}/faturas/:mes`, () =>
      HttpResponse.json(fatura()),
    ),
  )
  responderPrevia(PREVIA)
})
afterEach(() => vi.useRealTimers())

function responderPrevia(previa: PreviaDaImportacao) {
  servidor.use(
    http.post(`${API}/importacoes/previa`, async ({ request }) => {
      enviado = await lerFormulario(request)
      return HttpResponse.json(previa)
    }),
  )
}

async function mandarArquivo(
  usuario: ReturnType<typeof renderizarApp>['usuario'],
) {
  await usuario.upload(
    screen.getByLabelText(/Escolher arquivo/),
    new File(['date,title,amount'], 'fatura.csv'),
  )
  await screen.findByRole('heading', { level: 1, name: 'Revisar lançamentos' })
}

describe('importar a fatura para um cartão (#410)', () => {
  it('escolhe o cartão e o mês, revisa e salva na fatura', async () => {
    let salvo: ConfirmacaoDaImportacao | undefined
    servidor.use(
      http.post(`${API}/importacoes`, async ({ request }) => {
        salvo = (await request.json()) as ConfirmacaoDaImportacao
        return HttpResponse.json(
          {
            salvos: 1,
            ignorados: 0,
            levadosParaOCartao: 1,
            receitas: 0,
            despesas: 60,
          },
          { status: 201 },
        )
      }),
    )
    const { usuario, roteador } = renderizarApp('/conta/importar')

    await usuario.click(await screen.findByRole('button', { name: 'Roxinho' }))
    expect(screen.queryByRole('button', { name: 'Antigo' })).toBeNull()
    const meses = screen.getByRole('combobox', { name: 'Qual fatura?' })
    expect(meses).toHaveDisplayValue('Janeiro de 2027 (vence 05/01)')
    await usuario.selectOptions(meses, '2026-12')
    await usuario.selectOptions(meses, '2027-01')
    expect(await violacoesDeAcessibilidade()).toEqual([])
    await mandarArquivo(usuario)

    expect(enviado.get('cartaoId')?.texto).toBe(ID)
    expect(enviado.get('fatura')?.texto).toBe('2027-01')
    expect(
      screen.getByText(/^Roxinho, fatura de janeiro de 2027 ·/),
    ).toBeInTheDocument()
    const lista = screen.getByRole('list', { name: 'Lançamentos do extrato' })
    expect(lista).toHaveTextContent('10/12/2026 · Parcela 2 de 10')
    expect(
      within(lista)
        .getAllByRole<HTMLInputElement>('checkbox')
        .map((caixa) => caixa.checked),
    ).toEqual([true, true, false])
    expect(screen.queryByRole('note')).toBeNull()
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(
      screen.getByRole('button', { name: 'Salvar 2 lançamentos' }),
    )
    expect(
      await screen.findByText('1 já estava no app e passou para o cartão.'),
    ).toBeInTheDocument()
    expect(salvo).toMatchObject({
      cartaoId: ID,
      fatura: '2027-01',
      lancamentos: [
        { descricao: 'Mochila', parcela: 2, totalDeParcelas: 10 },
        { lancamentoId: PREVIA.lancamentos[1].parecido!.id },
      ],
    })
    await usuario.click(screen.getByRole('link', { name: 'Ver a fatura' }))
    expect(roteador.state.location.pathname).toBe(`/cartoes/${ID}`)
    expect(roteador.state.location.search).toBe('?fatura=2027-01')
  })

  it('a tela da fatura leva à importação já com o cartão e o mês', async () => {
    const { usuario } = renderizarApp(`/cartoes/${ID}?fatura=2027-01`)
    await usuario.click(
      await screen.findByRole('link', { name: 'Importar esta fatura' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Roxinho' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('combobox', { name: 'Qual fatura?' }),
    ).toHaveDisplayValue('Janeiro de 2027 (vence 05/01)')
  })

  it('fatura escolhida como conta: avisa e deixa escolher o cartão', async () => {
    const { usuario } = renderizarApp('/conta/importar')
    await screen.findByRole('button', { name: 'Roxinho' })
    await mandarArquivo(usuario)

    expect(enviado.has('cartaoId')).toBe(false)
    const aviso = screen.getByRole('note')
    expect(aviso).toHaveTextContent('Este arquivo é a fatura de um cartão.')
    expect(await violacoesDeAcessibilidade()).toEqual([])
    await usuario.click(
      within(aviso).getByRole('button', { name: 'Escolher o cartão' }),
    )
    // Pergunta antes de perder a revisão, como em "Trocar o arquivo".
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
  })

  it('avisa quando as datas parecem ser de outra fatura', async () => {
    responderPrevia({
      ...PREVIA,
      lancamentos: [linha({ data: '2026-11-10', descricao: 'Feira' })],
    })
    const { usuario } = renderizarApp('/conta/importar')
    await usuario.click(await screen.findByRole('button', { name: 'Roxinho' }))
    await mandarArquivo(usuario)

    expect(screen.getByRole('note')).toHaveTextContent(
      'Pelas datas, esta parece ser a fatura de dezembro de 2026.',
    )
  })

  it('sem cartão, a tela fica como sempre foi', async () => {
    servidor.use(http.get(`${API}/cartoes`, () => HttpResponse.json([])))
    const { usuario } = renderizarApp('/conta/importar')
    await screen.findByLabelText(/Escolher arquivo/)
    await mandarArquivo(usuario)

    expect(screen.queryByText('De onde é o arquivo?')).toBeNull()
    expect(screen.queryByRole('note')).toBeNull()
  })
})
