import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as abrir from '../arquivos/abrirNoAparelho.ts'
import * as salvar from '../arquivos/salvarNoAparelho.ts'
import { CHAVE_OPCOES_DO_CALENDARIO } from '../preferencias/opcoesDoCalendario.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import {
  CATEGORIA_DO_SALARIO,
  respostasPadrao,
  vencimento,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'
import { MENSAGEM_SEM_CONEXAO_DO_CALENDARIO } from './AdicionarAoCalendarioPagina.tsx'

vi.mock('../arquivos/abrirNoAparelho.ts', () => ({ abrirNoAparelho: vi.fn() }))
vi.mock('../arquivos/salvarNoAparelho.ts', () => ({
  salvarNoAparelho: vi.fn(),
}))

const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Mobile Safari/537.36'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'

const INTERNET = vencimento({ vencimento: '2026-12-10' })
const SALARIO = vencimento({
  contaId: 'salario',
  descricao: 'Salário',
  valor: 4800,
  vencimento: '2026-12-15',
  categoria: CATEGORIA_DO_SALARIO,
})

/** Hoje, nos testes: segunda, 07/12/2026. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 7, 10, 0))
  servidor.use(...respostasPadrao())
  servidor.use(
    http.get(`${API}/contas/vencimentos`, () =>
      HttpResponse.json([INTERNET, SALARIO]),
    ),
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.mocked(abrir.abrirNoAparelho).mockClear()
  vi.mocked(salvar.salvarNoAparelho).mockClear()
  Reflect.deleteProperty(navigator, 'share')
  Reflect.deleteProperty(navigator, 'canShare')
})

/** Responde o .ics e guarda os parâmetros pedidos. */
function responderIcs() {
  const pedidos: URLSearchParams[] = []
  servidor.use(
    http.get(`${API}/contas/calendario.ics`, ({ request }) => {
      pedidos.push(new URL(request.url).searchParams)
      return new HttpResponse('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', {
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'attachment; filename="guarda-contas.ics"',
        },
      })
    }),
  )
  return pedidos
}

function noCelular(userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  const share = vi.fn(() => Promise.resolve())
  Object.defineProperty(navigator, 'canShare', {
    value: () => true,
    configurable: true,
  })
  Object.defineProperty(navigator, 'share', {
    value: share,
    configurable: true,
  })
  return share
}

describe('adicionar as contas ao calendário do aparelho (#310)', () => {
  it('as Contas levam à tela, com as opções e a prévia', async () => {
    const { usuario, roteador } = renderizarApp('/contas')

    await usuario.click(
      await screen.findByRole('link', { name: 'Adicionar ao calendário' }),
    )

    expect(roteador.state.location.pathname).toBe('/contas/calendario')
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Adicionar ao calendário',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'A pagar' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'A receber' })).toBeChecked()
    expect(
      screen.getByRole('checkbox', { name: 'Mostrar o valor no título' }),
    ).toBeChecked()
    expect(screen.getByLabelText('Nome do calendário')).toHaveValue(
      'Guardá — Contas',
    )
    const previa = screen
      .getByRole('heading', { name: 'Como aparece no calendário' })
      .closest('section')!
    expect(
      await within(previa).findByText(/^Pagar Internet · R\$/),
    ).toBeInTheDocument()
    expect(
      within(previa).getByText('Dia inteiro · 10 de dez. · repete todo mês'),
    ).toBeInTheDocument()
    expect(within(previa).getByText(/^Receber Salário/)).toBeInTheDocument()
  })

  it('as opções mudam a prévia e ficam guardadas para a próxima vez', async () => {
    const { usuario } = renderizarApp('/contas/calendario')
    await screen.findByText(/^Pagar Internet · R\$/)

    await usuario.click(screen.getByRole('checkbox', { name: 'A receber' }))
    await usuario.click(
      screen.getByRole('checkbox', { name: 'Mostrar o valor no título' }),
    )
    await usuario.clear(screen.getByLabelText('Nome do calendário'))
    await usuario.type(screen.getByLabelText('Nome do calendário'), 'Casa')

    expect(screen.getByText('Pagar Internet')).toBeInTheDocument()
    expect(screen.queryByText(/Salário/)).toBeNull()
    expect(
      screen.getByText(/quem vê a tela bloqueada do seu celular/),
    ).toBeInTheDocument()
    expect(
      JSON.parse(localStorage.getItem(CHAVE_OPCOES_DO_CALENDARIO)!),
    ).toEqual({
      aPagar: true,
      aReceber: false,
      valorNoTitulo: false,
      detalhes: true,
      nome: 'Casa',
    })
  })

  it('sem nenhum tipo de conta, explica e não deixa adicionar', async () => {
    const { usuario } = renderizarApp('/contas/calendario')
    await screen.findByText(/^Pagar Internet/)

    await usuario.click(screen.getByRole('checkbox', { name: 'A pagar' }))
    await usuario.click(screen.getByRole('checkbox', { name: 'A receber' }))

    expect(
      screen.getByRole('group', { name: 'Quais contas entram' }),
    ).toHaveAccessibleDescription('Escolha pelo menos um tipo de conta.')
    expect(
      screen.getByRole('button', { name: 'Adicionar ao calendário' }),
    ).toBeDisabled()
  })

  it('no computador: baixa o arquivo com as opções e explica como abrir', async () => {
    const pedidos = responderIcs()
    localStorage.setItem(
      CHAVE_OPCOES_DO_CALENDARIO,
      JSON.stringify({
        aPagar: true,
        aReceber: false,
        valorNoTitulo: false,
        detalhes: true,
        nome: 'Casa',
      }),
    )
    const { usuario } = renderizarApp('/contas/calendario')
    expect(
      await screen.findByText(/O arquivo das contas é baixado/),
    ).toBeInTheDocument()
    await screen.findByText('Pagar Internet')

    await usuario.click(
      screen.getByRole('button', { name: 'Adicionar ao calendário' }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Pronto: guarda-contas.ics foi baixado.',
    )
    expect(Object.fromEntries(pedidos[0])).toEqual({
      tipos: 'PAGAR',
      valorNoTitulo: 'false',
      detalhes: 'true',
      nome: 'Casa',
    })
    const [arquivo, nome] = vi.mocked(salvar.salvarNoAparelho).mock.calls[0]
    expect(nome).toBe('guarda-contas.ics')
    expect(await arquivo.text()).toContain('BEGIN:VCALENDAR')
  })

  it('no Android: compartilha o arquivo direto para o app de calendário', async () => {
    responderIcs()
    const share = noCelular(ANDROID)
    const { usuario } = renderizarApp('/contas/calendario')
    expect(
      await screen.findByText(/o celular pergunta só em qual agenda guardar/),
    ).toBeInTheDocument()
    await screen.findByText(/^Pagar Internet/)

    await usuario.click(
      screen.getByRole('button', { name: 'Adicionar ao calendário' }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Pronto: as contas foram para o calendário.',
    )
    const [{ files }] = share.mock.calls[0] as unknown as [{ files: File[] }]
    expect(files[0].name).toBe('guarda-contas.ics')
    expect(files[0].type).toBe('text/calendar')
    expect(salvar.salvarNoAparelho).not.toHaveBeenCalled()
  })

  it('no iPhone: abre o arquivo, e o calendário mostra "Adicionar todos"', async () => {
    responderIcs()
    noCelular(IPHONE)
    const { usuario } = renderizarApp('/contas/calendario')
    await screen.findByText(/^Pagar Internet/)

    await usuario.click(
      screen.getByRole('button', { name: 'Adicionar ao calendário' }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      'O calendário abriu com as contas: toque em "Adicionar todos".',
    )
    expect(abrir.abrirNoAparelho).toHaveBeenCalledOnce()
  })

  it('sem internet, explica que precisa de conexão', async () => {
    servidor.use(
      http.get(`${API}/contas/calendario.ics`, () => HttpResponse.error()),
    )
    const { usuario } = renderizarApp('/contas/calendario')
    await screen.findByText(/^Pagar Internet/)

    await usuario.click(
      screen.getByRole('button', { name: 'Adicionar ao calendário' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      MENSAGEM_SEM_CONEXAO_DO_CALENDARIO,
    )
  })

  it('sem contas em aberto, convida a cadastrar uma', async () => {
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () => HttpResponse.json([])),
    )
    renderizarApp('/contas/calendario')

    expect(
      await screen.findByText(/Nenhuma conta em aberto para o calendário/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Adicionar ao calendário' }),
    ).toBeDisabled()
  })

  it('não tem problemas de acessibilidade', async () => {
    renderizarApp('/contas/calendario')
    await screen.findByText(/^Pagar Internet/)

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })
})
