import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContaEnviada } from '../api/tipos.ts'
import { MENSAGEM_SEM_CONEXAO } from '../contas/conexao.ts'
import {
  CATEGORIA_DO_SALARIO,
  conta,
  respostasPadrao,
  SALARIO,
  TRANSPORTE,
  transacao,
  vencimento,
} from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ID = '00000000-0000-4000-8000-0000000000c1'

/** Hoje, nos testes: segunda, 07/12/2026. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 7, 10, 0))
  servidor.use(...respostasPadrao())
})
afterEach(() => vi.useRealTimers())

function responderVencimentos(...vencimentos: ReturnType<typeof vencimento>[]) {
  servidor.use(
    http.get(`${API}/contas/vencimentos`, () => HttpResponse.json(vencimentos)),
  )
}

const ALUGUEL_ATRASADO = vencimento({
  contaId: 'aluguel',
  descricao: 'Aluguel',
  valor: 1200,
  vencimento: '2026-12-05',
  situacao: 'ATRASADA',
})
const INTERNET_HOJE = vencimento({ vencimento: '2026-12-07' })
const INTERNET_DE_JANEIRO = vencimento({ vencimento: '2027-01-07' })
const SALARIO_DIA_10 = vencimento({
  contaId: 'salario',
  descricao: 'Salário',
  valor: 4800,
  vencimento: '2026-12-10',
  categoria: CATEGORIA_DO_SALARIO,
})
const CARRO = vencimento({
  contaId: 'carro',
  descricao: 'Financiamento do carro',
  valor: 310,
  vencimento: '2026-12-20',
  repeticao: 'PARCELADA',
  parcela: 3,
  parcelas: 10,
})
const IPVA = vencimento({
  contaId: 'ipva',
  descricao: 'IPVA',
  valor: 40.9,
  vencimento: '2027-01-15',
  repeticao: 'ANUAL',
})
const INTERNET_PAGA = vencimento({
  vencimento: '2026-11-07',
  situacao: 'PAGA',
  pagamento: { transacaoId: 't1', valor: 104.5, data: '2026-11-08' },
})

describe('tela Contas (#305)', () => {
  it('a Conta leva às Contas', async () => {
    responderVencimentos()
    const { usuario, roteador } = renderizarApp('/conta')

    await usuario.click(
      screen.getByRole('link', { name: /^Contas a pagar e a receber/ }),
    )

    expect(roteador.state.location.pathname).toBe('/contas')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Contas' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute(
      'href',
      '/conta',
    )
  })

  it('mostra os totais do mês e as contas agrupadas, cada uma no próximo vencimento', async () => {
    let periodo = ''
    servidor.use(
      http.get(`${API}/contas/vencimentos`, ({ request }) => {
        periodo = new URL(request.url).search
        return HttpResponse.json([
          ALUGUEL_ATRASADO,
          INTERNET_HOJE,
          SALARIO_DIA_10,
          CARRO,
          INTERNET_DE_JANEIRO,
          IPVA,
          INTERNET_PAGA,
        ])
      }),
    )
    renderizarApp('/contas')

    const atrasadas = await screen.findByRole('heading', { name: 'Atrasadas' })
    // Do começo do mês passado até daqui a 1 ano.
    expect(periodo).toBe('?de=2026-11-01&ate=2027-12-07')

    expect(screen.getByText('A pagar até 31/12').nextSibling).toHaveTextContent(
      'R$ 1.609,90', // aluguel atrasado + internet + carro
    )
    expect(
      screen.getByText('A receber até 31/12').nextSibling,
    ).toHaveTextContent('R$ 4.800,00')
    expect(
      screen.getByRole('button', { name: 'Em aberto (5)', pressed: true }),
    ).toBeInTheDocument()

    // O R$ do Intl vem com espaço não separável: o texto é normalizado para comparar.
    const grupo = (titulo: HTMLElement) =>
      within(titulo.closest('section')!)
        .getAllByRole('button')
        .map((botao) => botao.textContent.replace(/\s/g, ' '))
    expect(grupo(atrasadas)).toEqual(['Aluguel05/12 · Todo mês− R$ 1.200,00'])
    expect(grupo(screen.getByRole('heading', { name: 'Esta semana' }))).toEqual(
      [
        'InternetHoje · Todo mês− R$ 99,90',
        'Salário10/12 · Todo mês+ R$ 4.800,00',
      ],
    )
    // A internet de janeiro não aparece de novo: a conta já está na semana.
    expect(
      grupo(screen.getByRole('heading', { name: 'Mais adiante' })),
    ).toEqual([
      'Financiamento do carro20/12 · Parcela 3 de 10− R$ 310,00',
      'IPVA15/01/2027 · Todo ano− R$ 40,90',
    ])
  })

  it('"Concluídas" mostra o que foi pago, com o valor e o dia de verdade', async () => {
    responderVencimentos(INTERNET_HOJE, INTERNET_PAGA)
    const { usuario } = renderizarApp('/contas')

    await usuario.click(
      await screen.findByRole('button', { name: 'Concluídas' }),
    )

    expect(screen.getByRole('button', { name: /^Internet/ })).toHaveTextContent(
      'InternetPaga em 08/11 · Todo mês− R$ 104,50',
    )
    expect(screen.queryByRole('heading', { name: 'Esta semana' })).toBeNull()
  })

  it('sem contas, convida a cadastrar a primeira', async () => {
    responderVencimentos()
    renderizarApp('/contas')

    expect(await screen.findByText('Nenhuma conta ainda')).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: 'Nova conta' }).at(-1),
    ).toHaveAttribute('href', '/contas/nova')
  })

  it('sem internet, avisa que as contas precisam de conexão e tenta de novo', async () => {
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () => HttpResponse.error(), {
        once: true,
      }),
    )
    const { usuario } = renderizarApp('/contas', undefined, { estrito: false })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      MENSAGEM_SEM_CONEXAO,
    )
    responderVencimentos(INTERNET_HOJE)
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(
      await screen.findByRole('heading', { name: 'Esta semana' }),
    ).toBeInTheDocument()
  })
})

describe('nova conta e editar (#305)', () => {
  it('cadastra uma conta mensal e volta para as Contas com um aviso', async () => {
    responderVencimentos()
    let enviada: ContaEnviada | undefined
    servidor.use(
      http.post(`${API}/contas`, async ({ request }) => {
        enviada = (await request.json()) as ContaEnviada
        return HttpResponse.json(conta(), { status: 201 })
      }),
    )
    const { usuario, roteador } = renderizarApp('/contas')

    await usuario.click(
      (await screen.findAllByRole('link', { name: 'Nova conta' }))[0],
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Nova conta' }),
    ).toBeInTheDocument()
    await usuario.type(screen.getByLabelText('Descrição'), 'Internet')
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '9990')
    await usuario.type(
      screen.getByLabelText('Primeiro vencimento'),
      '2026-12-10',
    )
    await usuario.click(screen.getByRole('button', { name: 'Transporte' }))
    expect(screen.getByRole('radio', { name: 'Todo mês' })).toBeChecked()
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))

    expect(await screen.findByText('Conta criada.')).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/contas')
    expect(enviada).toEqual({
      descricao: 'Internet',
      valor: 99.9,
      categoriaId: TRANSPORTE.id,
      primeiroVencimento: '2026-12-10',
      repeticao: 'MENSAL',
    })
  })

  it('a parcelada pede em quantas vezes e mostra a última parcela', async () => {
    let enviada: ContaEnviada | undefined
    servidor.use(
      http.post(`${API}/contas`, async ({ request }) => {
        enviada = (await request.json()) as ContaEnviada
        return HttpResponse.json(conta(), { status: 201 })
      }),
    )
    responderVencimentos()
    const { usuario } = renderizarApp('/contas/nova')

    await usuario.type(screen.getByLabelText('Descrição'), 'Carro')
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '31000')
    await usuario.type(
      screen.getByLabelText('Primeiro vencimento'),
      '2026-10-20',
    )
    await usuario.click(
      await screen.findByRole('button', { name: 'Transporte' }),
    )
    await usuario.click(screen.getByRole('radio', { name: 'Parcelada' }))
    await usuario.type(
      screen.getByRole('textbox', { name: 'Em quantas vezes?' }),
      '10',
    )

    expect(screen.getByText('Última: 20/07/2027')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))
    await screen.findByText('Conta criada.')
    expect(enviada).toMatchObject({ repeticao: 'PARCELADA', parcelas: 10 })
  })

  it('a de todo mês pode ter um fim, com a data da última e o total (#400)', async () => {
    let enviada: ContaEnviada | undefined
    servidor.use(
      http.post(`${API}/contas`, async ({ request }) => {
        enviada = (await request.json()) as ContaEnviada
        return HttpResponse.json(conta(), { status: 201 })
      }),
    )
    responderVencimentos()
    const { usuario } = renderizarApp('/contas/nova')
    await usuario.type(screen.getByLabelText('Descrição'), 'Academia')
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '9990')
    await usuario.type(
      screen.getByLabelText('Primeiro vencimento'),
      '2027-01-05',
    )
    await usuario.click(
      await screen.findByRole('button', { name: 'Transporte' }),
    )
    expect(screen.getByRole('radio', { name: 'Sem fim' })).toBeChecked()

    await usuario.click(screen.getByRole('radio', { name: 'Alguns meses' }))
    const campo = screen.getByRole('textbox', { name: 'Por quantos meses?' })
    expect(campo).toHaveValue('12')
    expect(campo).toHaveAccessibleDescription(
      'A última vence em 05/12/2027. No total, R$\u00a01.198,80.',
    )
    await usuario.click(screen.getByRole('button', { name: 'Um mês a menos' }))
    expect(campo).toHaveValue('11')
    await usuario.clear(campo)
    await usuario.type(campo, '1')
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))
    expect(campo).toHaveAccessibleDescription(
      'Informe por quantos meses, de 2 a 120.',
    )

    await usuario.click(screen.getByRole('button', { name: 'Um mês a mais' }))
    expect(campo).toHaveValue('2')
    expect(
      screen.getByRole('button', { name: 'Um mês a menos' }),
    ).toBeDisabled()
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))
    await screen.findByText('Conta criada.')
    expect(enviada).toMatchObject({ repeticao: 'MENSAL', meses: 2 })
  })

  it('editar: abre com o fim salvo, e o erro da API sobre um mês já pago aparece no campo (#400)', async () => {
    servidor.use(
      http.get(`${API}/contas/:id`, () =>
        HttpResponse.json(conta({ meses: 12, ultimoVencimento: '2027-10-10' })),
      ),
      http.put(`${API}/contas/:id`, () =>
        HttpResponse.json(
          {
            status: 400,
            detail: 'Confira os campos.',
            erros: [
              {
                campo: 'meses',
                mensagem:
                  'O vencimento de 10/12/2026 já foi pago. A conta precisa ir pelo menos até ele.',
              },
            ],
          },
          { status: 400 },
        ),
      ),
    )
    const { usuario } = renderizarApp('/contas/id-da-conta')
    const campo = await screen.findByRole('textbox', {
      name: 'Por quantos meses?',
    })
    expect(campo).toHaveValue('12')

    await usuario.click(
      await screen.findByRole('button', { name: 'Salvar alterações' }),
    )

    await waitFor(() =>
      expect(campo).toHaveAccessibleDescription(
        'O vencimento de 10/12/2026 já foi pago. A conta precisa ir pelo menos até ele.',
      ),
    )
  })

  it('confere os campos antes de enviar', async () => {
    const enviar = vi.fn()
    servidor.use(http.post(`${API}/contas`, enviar))
    const { usuario } = renderizarApp('/contas/nova')
    await screen.findByRole('button', { name: 'Transporte' })

    await usuario.click(screen.getByRole('radio', { name: 'Parcelada' }))
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))

    expect(screen.getByLabelText('Descrição')).toHaveAccessibleDescription(
      'A descrição é obrigatória.',
    )
    expect(
      screen.getByText('O valor deve ser maior que zero.'),
    ).toBeInTheDocument()
    expect(screen.getByText('A categoria é obrigatória.')).toBeInTheDocument()
    expect(screen.getByText('O vencimento é obrigatório.')).toBeInTheDocument()
    expect(
      screen.getByText('Informe em quantas vezes, de 2 a 120.'),
    ).toBeInTheDocument()
    expect(enviar).not.toHaveBeenCalled()
  })

  it('a receber mostra só as categorias de receita', async () => {
    const { usuario } = renderizarApp('/contas/nova')
    await screen.findByRole('button', { name: 'Transporte' })

    await usuario.click(screen.getByRole('button', { name: 'A receber' }))

    expect(
      screen.getByRole('button', { name: SALARIO.nome }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Transporte' })).toBeNull()
  })

  it('mostra o erro da API no campo certo', async () => {
    servidor.use(
      http.post(`${API}/contas`, () =>
        HttpResponse.json(
          {
            status: 400,
            title: 'Dados inválidos',
            detail: 'Confira os campos.',
            erros: [
              {
                campo: 'primeiroVencimento',
                mensagem:
                  'O vencimento deve estar entre 07/12/2025 e 07/12/2028.',
              },
            ],
          },
          { status: 400 },
        ),
      ),
    )
    const { usuario } = renderizarApp('/contas/nova')

    await usuario.type(screen.getByLabelText('Descrição'), 'Internet')
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '9990')
    await usuario.type(
      screen.getByLabelText('Primeiro vencimento'),
      '2026-12-10',
    )
    await usuario.click(
      await screen.findByRole('button', { name: 'Transporte' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))

    expect(
      await screen.findByText(
        'O vencimento deve estar entre 07/12/2025 e 07/12/2028.',
      ),
    ).toBeInTheDocument()
  })

  it('sem internet, salvar avisa que precisa de conexão', async () => {
    servidor.use(http.post(`${API}/contas`, () => HttpResponse.error()))
    const { usuario } = renderizarApp('/contas/nova')

    await usuario.type(screen.getByLabelText('Descrição'), 'Internet')
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '9990')
    await usuario.type(
      screen.getByLabelText('Primeiro vencimento'),
      '2026-12-10',
    )
    await usuario.click(
      await screen.findByRole('button', { name: 'Transporte' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      MENSAGEM_SEM_CONEXAO,
    )
  })

  it('edita uma conta: abre preenchida e salva as alterações', async () => {
    responderVencimentos()
    let enviada: ContaEnviada | undefined
    servidor.use(
      http.get(`${API}/contas/${ID}`, () =>
        HttpResponse.json(
          conta({
            descricao: 'Financiamento do carro',
            valor: 310,
            primeiroVencimento: '2025-10-20',
            repeticao: 'PARCELADA',
            parcelas: 24,
            ultimoVencimento: '2027-09-20',
          }),
        ),
      ),
      http.put(`${API}/contas/${ID}`, async ({ request }) => {
        enviada = (await request.json()) as ContaEnviada
        return HttpResponse.json(conta())
      }),
    )
    const { usuario } = renderizarApp(`/contas/${ID}`)

    const descricao = await screen.findByLabelText('Descrição')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Editar conta' }),
    ).toBeInTheDocument()
    expect(descricao).toHaveValue('Financiamento do carro')
    expect(screen.getByRole('textbox', { name: 'Valor' })).toHaveValue('310,00')
    expect(screen.getByRole('radio', { name: 'Parcelada' })).toBeChecked()
    expect(screen.getByText('Última: 20/09/2027')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Transporte', pressed: true }),
    ).toBeInTheDocument()

    await usuario.clear(descricao)
    await usuario.type(descricao, 'Carro')
    await usuario.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    )

    expect(await screen.findByText('Conta salva.')).toBeInTheDocument()
    // O vencimento de mais de 1 ano atrás não mudou: continua valendo.
    expect(enviada).toEqual({
      descricao: 'Carro',
      valor: 310,
      categoriaId: TRANSPORTE.id,
      primeiroVencimento: '2025-10-20',
      repeticao: 'PARCELADA',
      parcelas: 24,
    })
  })

  it('exclui com confirmação, avisando que os lançamentos ficam', async () => {
    responderVencimentos()
    const excluir = vi.fn(() => new HttpResponse(null, { status: 204 }))
    servidor.use(
      http.get(`${API}/contas/${ID}`, () => HttpResponse.json(conta())),
      http.delete(`${API}/contas/${ID}`, async () => {
        await delay(20)
        return excluir()
      }),
    )
    const { usuario, roteador } = renderizarApp(`/contas/${ID}`)

    await usuario.click(
      await screen.findByRole('button', { name: 'Excluir conta' }),
    )
    expect(
      screen.getByText(
        'Excluir esta conta? Os lançamentos que ela já gerou continuam no Mês.',
      ),
    ).toBeInTheDocument()
    await esperarFoco(screen.getByRole('button', { name: 'Cancelar' }))
    await usuario.click(screen.getByRole('button', { name: 'Excluir' }))

    expect(await screen.findByText('Conta excluída.')).toBeInTheDocument()
    expect(excluir).toHaveBeenCalledOnce()
    expect(roteador.state.location.pathname).toBe('/contas')
  })

  it('conta que não existe (ou de outra pessoa) mostra que não foi encontrada', async () => {
    servidor.use(
      http.get(`${API}/contas/${ID}`, () =>
        HttpResponse.json(
          {
            status: 404,
            title: 'Conta não encontrada',
            detail: 'Conta não encontrada',
          },
          { status: 404 },
        ),
      ),
    )
    renderizarApp(`/contas/${ID}`)

    expect(
      await screen.findByText(
        'Conta não encontrada. Ela pode ter sido excluída.',
      ),
    ).toBeInTheDocument()
  })
})

describe('código do boleto em Nova conta (#306)', () => {
  /** Inventado, com os dígitos certos: vencimento 10/12/2026 e R$ 159,90. */
  const BOLETO = '34191.23454 67890.123457 67890.123457 4 16560000015990'

  it('digitar o código preenche o valor e o vencimento', async () => {
    const { usuario } = renderizarApp('/contas/nova')
    await screen.findByRole('button', { name: 'Transporte' })

    await usuario.type(
      screen.getByLabelText('Tem o boleto? Cole o código (opcional)'),
      BOLETO,
    )

    expect(screen.getByRole('textbox', { name: 'Valor' })).toHaveValue('159,90')
    expect(screen.getByLabelText('Primeiro vencimento')).toHaveValue(
      '2026-12-10',
    )
    expect(
      screen.getByText('Pronto: valor e vencimento preenchidos.'),
    ).toBeInTheDocument()
  })

  it('"Colar" lê a área de transferência; boleto é sempre a pagar', async () => {
    const { usuario } = renderizarApp('/contas/nova')
    await screen.findByRole('button', { name: 'Transporte' })
    await usuario.click(screen.getByRole('button', { name: 'A receber' }))
    await navigator.clipboard.writeText(BOLETO)

    await usuario.click(screen.getByRole('button', { name: 'Colar' }))

    expect(
      await screen.findByText('Pronto: valor e vencimento preenchidos.'),
    ).toBeInTheDocument()
    expect(
      screen.getByLabelText('Tem o boleto? Cole o código (opcional)'),
    ).toHaveValue(BOLETO)
    expect(
      screen.getByRole('button', { name: 'A pagar', pressed: true }),
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Valor' })).toHaveValue('159,90')
  })

  it('código errado explica o motivo e continua no campo, sem mexer no formulário', async () => {
    const { usuario } = renderizarApp('/contas/nova')
    await screen.findByRole('button', { name: 'Transporte' })
    const campo = screen.getByLabelText(
      'Tem o boleto? Cole o código (opcional)',
    )

    // Um número trocado no valor (o último): o dígito geral não confere.
    await usuario.type(campo, BOLETO.slice(0, -1) + '1')

    expect(campo).toHaveAccessibleDescription(
      'Os números do código não conferem. Confira se nenhum número foi trocado.',
    )
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(campo).toHaveValue(BOLETO.slice(0, -1) + '1')
    expect(screen.getByRole('textbox', { name: 'Valor' })).toHaveValue('0,00')
  })

  it('enquanto digita não acusa erro; ao sair do campo incompleto, explica o tamanho', async () => {
    const { usuario } = renderizarApp('/contas/nova')
    await screen.findByRole('button', { name: 'Transporte' })
    const campo = screen.getByLabelText(
      'Tem o boleto? Cole o código (opcional)',
    )

    await usuario.type(campo, '34191')
    expect(campo).not.toHaveAttribute('aria-invalid')

    await usuario.tab()
    expect(campo).toHaveAccessibleDescription(
      'O código tem 5 números. O de um boleto tem 47, e o de contas de luz, água e tributos, 48.',
    )
  })

  it('não aparece na edição', async () => {
    servidor.use(
      http.get(`${API}/contas/${ID}`, () => HttpResponse.json(conta())),
    )
    renderizarApp(`/contas/${ID}`)

    await screen.findByLabelText('Descrição')
    expect(
      screen.queryByLabelText('Tem o boleto? Cole o código (opcional)'),
    ).toBeNull()
  })
})

describe('pagar ou receber e desfazer (#307)', () => {
  const INTERNET_PAGA_HOJE = vencimento({
    vencimento: '2026-12-07',
    situacao: 'PAGA',
    pagamento: { transacaoId: 't2', valor: 104.5, data: '2026-12-07' },
  })

  it('paga com o valor de verdade, avisa e o "Desfazer" do aviso apaga o lançamento', async () => {
    let lista = [INTERNET_HOJE, INTERNET_DE_JANEIRO]
    let pagamento: unknown
    const desfazer = vi.fn(() => new HttpResponse(null, { status: 204 }))
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () => HttpResponse.json(lista)),
      http.post(`${API}/contas/${ID}/pagamentos`, async ({ request }) => {
        pagamento = await request.json()
        lista = [INTERNET_PAGA_HOJE, INTERNET_DE_JANEIRO]
        return HttpResponse.json(transacao({ id: 't2' }), { status: 201 })
      }),
      http.delete(`${API}/contas/${ID}/pagamentos/2026-12-07`, () => {
        lista = [INTERNET_HOJE, INTERNET_DE_JANEIRO]
        return desfazer()
      }),
    )
    const { usuario } = renderizarApp('/contas')

    await usuario.click(
      await screen.findByRole('button', { name: /^Internet/ }),
    )

    const folha = screen.getByRole('dialog', { name: 'Pagar Internet' })
    expect(folha).toHaveTextContent('Transporte · vence hoje · todo mês')
    const valor = within(folha).getByRole('textbox', { name: 'Valor pago' })
    await esperarFoco(valor)
    expect(valor).toHaveValue('99,90')
    // O R$ do Intl vem com espaço não separável; a expressão aceita qualquer espaço.
    expect(valor).toHaveAccessibleDescription(
      /^Previsto: R\$\s99,90\. Mudou\? Ajuste aqui\.$/,
    )
    expect(within(folha).getByLabelText('Data do pagamento')).toHaveValue(
      '2026-12-07',
    )
    expect(folha).toHaveTextContent(
      'Vira um lançamento de despesa no Mês, em Transporte. O próximo vencimento fica para 07/01/2027.',
    )

    await usuario.clear(valor)
    await usuario.type(valor, '10450')
    await usuario.click(
      within(folha).getByRole('button', { name: 'Confirmar pagamento' }),
    )

    expect(await screen.findByText('Pago: Internet.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(pagamento).toEqual({
      vencimento: '2026-12-07',
      valor: 104.5,
      data: '2026-12-07',
    })
    // A lista foi atualizada: a internet de hoje saiu das em aberto.
    expect(
      await screen.findByRole('button', { name: /^Internet07\/01\/2027/ }),
    ).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Desfazer' }))

    expect(await screen.findByText('Pagamento desfeito.')).toBeInTheDocument()
    expect(desfazer).toHaveBeenCalledOnce()
    expect(
      await screen.findByRole('button', { name: /^InternetHoje/ }),
    ).toBeInTheDocument()
  })

  it('conta a receber: "Receber", "Valor recebido" e "Confirmar recebimento"', async () => {
    responderVencimentos(SALARIO_DIA_10)
    const { usuario } = renderizarApp('/contas')

    await usuario.click(await screen.findByRole('button', { name: /^Salário/ }))

    const folha = screen.getByRole('dialog', { name: 'Receber Salário' })
    expect(
      within(folha).getByRole('textbox', { name: 'Valor recebido' }),
    ).toHaveValue('4.800,00')
    expect(
      within(folha).getByLabelText('Data do recebimento'),
    ).toBeInTheDocument()
    expect(
      within(folha).getByRole('button', { name: 'Confirmar recebimento' }),
    ).toBeInTheDocument()
    expect(folha).toHaveTextContent('Vira um lançamento de receita no Mês')
  })

  it('a atrasada diz quando venceu; "Editar conta" leva à edição', async () => {
    responderVencimentos(ALUGUEL_ATRASADO)
    servidor.use(
      http.get(`${API}/contas/aluguel`, () =>
        HttpResponse.json(conta({ id: 'aluguel', descricao: 'Aluguel' })),
      ),
    )
    const { usuario, roteador } = renderizarApp('/contas')

    await usuario.click(await screen.findByRole('button', { name: /^Aluguel/ }))
    const folha = screen.getByRole('dialog', { name: 'Pagar Aluguel' })
    expect(folha).toHaveTextContent('venceu em 05/12')

    await usuario.click(
      within(folha).getByRole('link', { name: 'Editar conta' }),
    )

    expect(roteador.state.location.pathname).toBe('/contas/aluguel')
  })

  it('cancelar fecha a folha e devolve o foco para a conta', async () => {
    responderVencimentos(INTERNET_HOJE)
    const { usuario } = renderizarApp('/contas')
    const linha = await screen.findByRole('button', { name: /^Internet/ })

    await usuario.click(linha)
    await usuario.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Cancelar',
      }),
    )

    expect(screen.queryByRole('dialog')).toBeNull()
    await esperarFoco(() => screen.getByRole('button', { name: /^Internet/ }))
  })

  it('pago em outro aparelho: mostra o motivo e atualiza a lista', async () => {
    let pedidos = 0
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () => {
        pedidos++
        return HttpResponse.json([INTERNET_HOJE])
      }),
      http.post(`${API}/contas/${ID}/pagamentos`, () =>
        HttpResponse.json(
          {
            status: 409,
            title: 'Vencimento já pago',
            detail:
              'Este vencimento já foi pago ou recebido. Desfaça o pagamento para lançar de novo.',
          },
          { status: 409 },
        ),
      ),
    )
    const { usuario } = renderizarApp('/contas', undefined, { estrito: false })

    await usuario.click(
      await screen.findByRole('button', { name: /^Internet/ }),
    )
    await usuario.click(
      screen.getByRole('button', { name: 'Confirmar pagamento' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Este vencimento já foi pago ou recebido.',
    )
    await waitFor(() => expect(pedidos).toBe(2))
  })

  it('sem internet, avisa na folha e não fecha', async () => {
    responderVencimentos(INTERNET_HOJE)
    servidor.use(
      http.post(`${API}/contas/${ID}/pagamentos`, () => HttpResponse.error()),
    )
    const { usuario } = renderizarApp('/contas')

    await usuario.click(
      await screen.findByRole('button', { name: /^Internet/ }),
    )
    await usuario.click(
      screen.getByRole('button', { name: 'Confirmar pagamento' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      MENSAGEM_SEM_CONEXAO,
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('nas Concluídas, mostra o pagamento, o lançamento gerado e desfaz', async () => {
    let lista = [INTERNET_PAGA]
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () => HttpResponse.json(lista)),
      http.delete(`${API}/contas/${ID}/pagamentos/2026-11-07`, () => {
        lista = []
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { usuario } = renderizarApp('/contas')
    await usuario.click(
      await screen.findByRole('button', { name: 'Concluídas' }),
    )

    await usuario.click(screen.getByRole('button', { name: /^Internet/ }))

    const folha = screen.getByRole('dialog', { name: 'Internet' })
    expect(folha).toHaveTextContent('Transporte · vencimento 07/11 · todo mês')
    expect(within(folha).getByText('Valor pago').nextSibling).toHaveTextContent(
      'R$ 104,50',
    )
    expect(within(folha).getByText('Pago em').nextSibling).toHaveTextContent(
      '08/11/2026',
    )
    expect(
      within(folha).getByRole('link', { name: 'Ver lançamento' }),
    ).toHaveAttribute('href', '/lancamentos/t1')

    await usuario.click(
      within(folha).getByRole('button', { name: 'Desfazer pagamento' }),
    )

    expect(await screen.findByText('Pagamento desfeito.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(
      await screen.findByText('Nada pago por aqui ainda'),
    ).toBeInTheDocument()
  })
})
