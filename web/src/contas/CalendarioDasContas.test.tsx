import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHAVE_VISAO_DAS_CONTAS } from '../preferencias/visaoDasContas.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import {
  CATEGORIA_DO_SALARIO,
  respostasPadrao,
  transacao,
  vencimento,
} from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ID = '00000000-0000-4000-8000-0000000000c1'

const ALUGUEL = vencimento({
  contaId: 'aluguel',
  descricao: 'Aluguel',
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

/** Hoje, nos testes: segunda, 07/12/2026. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 7, 10, 0))
  servidor.use(...respostasPadrao())
})
afterEach(() => vi.useRealTimers())

/** Responde os vencimentos e guarda os períodos pedidos. */
function responder(lista: () => ReturnType<typeof vencimento>[]) {
  const periodos: string[] = []
  servidor.use(
    http.get(`${API}/contas/vencimentos`, ({ request }) => {
      periodos.push(new URL(request.url).search)
      return HttpResponse.json(lista())
    }),
  )
  return periodos
}

describe('contas no calendário do app (#309)', () => {
  it('"Calendário" mostra a grade do mês com as marcas, e o app lembra a escolha', async () => {
    responder(() => [ALUGUEL, INTERNET, SALARIO])
    const { usuario } = renderizarApp('/contas')

    await usuario.click(
      await screen.findByRole('button', { name: 'Calendário' }),
    )

    expect(
      screen.getByRole('heading', { level: 2, name: 'Dezembro de 2026' }),
    ).toBeInTheDocument()
    const dias = screen.getByRole('group', { name: 'Dias de dezembro de 2026' })
    expect(
      await within(dias).findByRole('button', {
        name: '5 de dezembro, 1 conta atrasada',
      }),
    ).toBeInTheDocument()
    const hoje = within(dias).getByRole('button', {
      name: '7 de dezembro, 1 conta a pagar',
    })
    expect(hoje).toHaveAttribute('aria-current', 'date')
    expect(hoje).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(dias).getByRole('button', {
        name: '10 de dezembro, 1 conta a receber',
      }),
    ).toBeInTheDocument()
    expect(
      within(dias).getByRole('button', { name: '1 de dezembro' }),
    ).toBeInTheDocument()
    expect(localStorage.getItem(CHAVE_VISAO_DAS_CONTAS)).toBe('calendario')
    // O dia de hoje já aparece escolhido, com as contas dele.
    expect(
      screen.getByRole('heading', { name: 'Hoje, segunda, 7 de dezembro' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Pagar Internet' }),
    ).toBeInTheDocument()
  })

  it('abre direto no calendário quando foi a última escolha', async () => {
    localStorage.setItem(CHAVE_VISAO_DAS_CONTAS, 'calendario')
    responder(() => [])
    renderizarApp('/contas')

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: 'Dezembro de 2026',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Calendário', pressed: true }),
    ).toBeInTheDocument()
  })

  it('tocar num dia mostra as contas dele', async () => {
    localStorage.setItem(CHAVE_VISAO_DAS_CONTAS, 'calendario')
    responder(() => [ALUGUEL, INTERNET, SALARIO])
    const { usuario } = renderizarApp('/contas')

    await usuario.click(
      await screen.findByRole('button', {
        name: '10 de dezembro, 1 conta a receber',
      }),
    )

    const secao = screen
      .getByRole('heading', { name: 'Quinta, 10 de dezembro' })
      .closest('section')!
    expect(
      within(secao).getByRole('button', { name: 'Receber Salário' }),
    ).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: '1 de dezembro' }))
    expect(screen.getByText('Nenhuma conta neste dia.')).toBeInTheDocument()
  })

  it('as setas do teclado andam pelos dias, com o foco junto', async () => {
    localStorage.setItem(CHAVE_VISAO_DAS_CONTAS, 'calendario')
    responder(() => [INTERNET])
    const { usuario } = renderizarApp('/contas')
    const hoje = await screen.findByRole('button', {
      name: '7 de dezembro, 1 conta a pagar',
    })
    // Só o dia escolhido entra no Tab: a grade é uma parada só.
    expect(hoje).toHaveAttribute('tabindex', '0')
    expect(
      screen.getByRole('button', { name: '8 de dezembro' }),
    ).toHaveAttribute('tabindex', '-1')

    hoje.focus()
    await usuario.keyboard('{ArrowRight}')
    await esperarFoco(() =>
      screen.getByRole('button', { name: '8 de dezembro' }),
    )
    expect(
      screen.getByRole('button', { name: '8 de dezembro' }),
    ).toHaveAttribute('aria-pressed', 'true')

    await usuario.keyboard('{ArrowDown}')
    await esperarFoco(() =>
      screen.getByRole('button', { name: '15 de dezembro' }),
    )
    await usuario.keyboard('{End}')
    await esperarFoco(() =>
      screen.getByRole('button', { name: '19 de dezembro' }),
    )
    expect(
      screen.getByRole('heading', { name: 'Sábado, 19 de dezembro' }),
    ).toBeInTheDocument()
  })

  it('as setas do mês trocam o mês e buscam as contas dele', async () => {
    localStorage.setItem(CHAVE_VISAO_DAS_CONTAS, 'calendario')
    const periodos = responder(() => [])
    const { usuario } = renderizarApp('/contas')
    await screen.findByRole('heading', { level: 2, name: 'Dezembro de 2026' })

    await usuario.click(screen.getByRole('button', { name: 'Próximo mês' }))

    expect(
      screen.getByRole('heading', { level: 2, name: 'Janeiro de 2027' }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(periodos).toContain('?de=2027-01-01&ate=2027-01-31'),
    )
    // Em outro mês, o dia escolhido é o dia 1.
    expect(
      await screen.findByRole('heading', { name: 'Sexta, 1 de janeiro' }),
    ).toBeInTheDocument()
  })

  it('pagar pelo dia atualiza o calendário', async () => {
    localStorage.setItem(CHAVE_VISAO_DAS_CONTAS, 'calendario')
    let pago = false
    responder(() =>
      pago
        ? [
            vencimento({
              ...INTERNET,
              situacao: 'PAGA',
              pagamento: { transacaoId: 't1', valor: 99.9, data: '2026-12-07' },
            }),
          ]
        : [INTERNET],
    )
    servidor.use(
      http.post(`${API}/contas/${ID}/pagamentos`, () => {
        pago = true
        return HttpResponse.json(transacao(), { status: 201 })
      }),
    )
    const { usuario } = renderizarApp('/contas')

    await usuario.click(
      await screen.findByRole('button', { name: 'Pagar Internet' }),
    )
    await usuario.click(
      screen.getByRole('button', { name: 'Confirmar pagamento' }),
    )

    expect(await screen.findByText('Pago: Internet.')).toBeInTheDocument()
    expect(
      await screen.findByRole('button', {
        name: '7 de dezembro, 1 conta paga',
      }),
    ).toBeInTheDocument()
  })

  it('não tem problemas de acessibilidade', async () => {
    localStorage.setItem(CHAVE_VISAO_DAS_CONTAS, 'calendario')
    responder(() => [ALUGUEL, INTERNET, SALARIO])
    renderizarApp('/contas')
    await screen.findByRole('button', { name: 'Pagar Internet' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })
})
