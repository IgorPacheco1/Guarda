import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MENSAGEM_SEM_CONEXAO } from '../contas/conexao.ts'
import {
  CATEGORIA_DO_SALARIO,
  respostasPadrao,
  transacao,
  vencimento,
} from '../testes/dados.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

/** Hoje, nos testes: segunda, 07/12/2026. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 7, 10, 0))
  servidor.use(...respostasPadrao())
})
afterEach(() => vi.useRealTimers())

const ALUGUEL = vencimento({
  contaId: 'aluguel',
  descricao: 'Aluguel',
  valor: 1200,
  vencimento: '2026-12-05',
  situacao: 'ATRASADA',
})
const INTERNET = vencimento({ vencimento: '2026-12-07' })
const SALARIO = vencimento({
  contaId: 'salario',
  descricao: 'Salário',
  valor: 4800,
  vencimento: '2026-12-10',
  categoria: CATEGORIA_DO_SALARIO,
})
const CARRO = vencimento({
  contaId: 'carro',
  descricao: 'Carro',
  vencimento: '2026-12-20',
})
const IPTU = vencimento({
  contaId: 'iptu',
  descricao: 'IPTU',
  vencimento: '2026-12-28',
})
const DE_JANEIRO = vencimento({
  contaId: 'ipva',
  descricao: 'IPVA',
  vencimento: '2027-01-15',
})

function responder(...vencimentos: ReturnType<typeof vencimento>[]) {
  servidor.use(
    http.get(`${API}/contas/vencimentos`, () => HttpResponse.json(vencimentos)),
  )
}

async function cartao() {
  const titulo = await screen.findByRole('heading', { name: 'Próximas contas' })
  return titulo.closest('section')!
}

describe('próximas contas no Mês (#308)', () => {
  it('mostra até 3 contas, as atrasadas primeiro, e quantas faltam', async () => {
    let periodo = ''
    servidor.use(
      http.get(`${API}/contas/vencimentos`, ({ request }) => {
        periodo = new URL(request.url).search
        return HttpResponse.json([
          SALARIO,
          CARRO,
          INTERNET,
          ALUGUEL,
          IPTU,
          DE_JANEIRO,
        ])
      }),
    )
    renderizarApp('/mes')

    const secao = await cartao()
    expect(periodo).toBe('?de=2026-12-01&ate=2026-12-31')
    const linhas = within(secao).getAllByRole('listitem')
    expect(linhas.map((l) => l.textContent?.replace(/\s/g, ' '))).toEqual([
      'AluguelAtrasada há 2 dias− R$ 1.200,00Pagar',
      'InternetVence hoje− R$ 99,90Pagar',
      'SalárioRecebe em 3 dias · 10/12+ R$ 4.800,00Receber',
    ])
    expect(
      within(secao).getByRole('button', { name: 'Pagar Aluguel' }),
    ).toBeInTheDocument()
    expect(
      within(secao).getByRole('button', { name: 'Receber Salário' }),
    ).toBeInTheDocument()
    // Carro e IPTU ficam de fora; o IPVA é do mês que vem.
    expect(secao).toHaveTextContent('Mais 2 contas até o fim do mês')
    expect(
      within(secao).getByRole('link', { name: 'Ver todas' }),
    ).toHaveAttribute('href', '/contas')
  })

  it('sem contas, o cartão não aparece', async () => {
    renderizarApp('/mes')

    await screen.findByText('Saldo do mês')
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Próximas contas' }),
      ).toBeNull(),
    )
  })

  it('se só o cartão falhar, mostra o erro e tenta de novo; o resto do Mês continua', async () => {
    servidor.use(
      http.get(
        `${API}/contas/vencimentos`,
        () =>
          HttpResponse.json(
            { status: 500, title: 'Erro', detail: 'O servidor não respondeu.' },
            { status: 500 },
          ),
        { once: true },
      ),
    )
    const { usuario } = renderizarApp('/mes', undefined, { estrito: false })

    const secao = await cartao()
    expect(within(secao).getByRole('alert')).toHaveTextContent(
      'O servidor não respondeu.',
    )
    expect(screen.getByText('Saldo do mês')).toBeInTheDocument()

    responder(INTERNET)
    await usuario.click(
      within(secao).getByRole('button', { name: 'Tentar de novo' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Pagar Internet' }),
    ).toBeInTheDocument()
  })

  it('sem internet, o cartão some quieto (as contas precisam de conexão)', async () => {
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () => HttpResponse.error()),
    )
    renderizarApp('/mes')

    await screen.findByText('Saldo do mês')
    await waitFor(() =>
      expect(screen.queryByText(MENSAGEM_SEM_CONEXAO)).toBeNull(),
    )
    expect(
      screen.queryByRole('heading', { name: 'Próximas contas' }),
    ).toBeNull()
  })

  it('pagar pelo cartão cria o lançamento e atualiza o saldo do Mês', async () => {
    let lista = [ALUGUEL]
    let saldos = 0
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () => HttpResponse.json(lista)),
      http.get(`${API}/saldo`, () => {
        saldos++
        return HttpResponse.json({
          de: '2026-12-01',
          ate: '2026-12-31',
          receitas: 0,
          despesas: saldos > 1 ? 1200 : 0,
          saldo: saldos > 1 ? -1200 : 0,
        })
      }),
      http.post(`${API}/contas/aluguel/pagamentos`, () => {
        lista = []
        return HttpResponse.json(transacao({ valor: 1200 }), { status: 201 })
      }),
    )
    const { usuario } = renderizarApp('/mes', undefined, { estrito: false })

    await usuario.click(
      await screen.findByRole('button', { name: 'Pagar Aluguel' }),
    )
    const folha = screen.getByRole('dialog', { name: 'Pagar Aluguel' })
    expect(folha).toHaveTextContent('venceu em 05/12')
    await usuario.click(
      within(folha).getByRole('button', { name: 'Confirmar pagamento' }),
    )

    expect(await screen.findByText('Pago: Aluguel.')).toBeInTheDocument()
    await waitFor(() => expect(saldos).toBe(2))
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Próximas contas' }),
      ).toBeNull(),
    )
  })

  it('em outro mês, mostra as contas daquele mês, pagas ou não', async () => {
    responder(
      vencimento({
        vencimento: '2026-11-07',
        situacao: 'PAGA',
        pagamento: { transacaoId: 't1', valor: 104.5, data: '2026-11-08' },
      }),
      vencimento({
        contaId: 'aluguel',
        descricao: 'Aluguel',
        vencimento: '2026-11-05',
        situacao: 'ATRASADA',
      }),
      // Atrasada de outubro: a API manda, mas não é deste mês.
      vencimento({
        contaId: 'luz',
        descricao: 'Luz',
        vencimento: '2026-10-20',
        situacao: 'ATRASADA',
      }),
    )
    renderizarApp('/mes?m=2026-11')

    const titulo = await screen.findByRole('heading', {
      name: 'Contas de novembro',
    })
    const linhas = within(titulo.closest('section')!).getAllByRole('listitem')
    expect(linhas.map((l) => l.textContent?.replace(/\s/g, ' '))).toEqual([
      'AluguelAtrasada há 32 dias− R$ 99,90Pagar',
      'InternetPaga em 08/11− R$ 99,90',
    ])
  })

  it('respeita o olho de esconder os valores', async () => {
    responder(INTERNET)
    const { usuario } = renderizarApp('/mes')
    const secao = await cartao()

    await usuario.click(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )

    expect(within(secao).getByText('valor escondido')).toBeInTheDocument()
    expect(secao).not.toHaveTextContent('99,90')
  })

  it('não tem problemas de acessibilidade, com a folha aberta também', async () => {
    responder(ALUGUEL, INTERNET)
    const { usuario } = renderizarApp('/mes')
    await cartao()

    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(screen.getByRole('button', { name: 'Pagar Aluguel' }))
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })
})
