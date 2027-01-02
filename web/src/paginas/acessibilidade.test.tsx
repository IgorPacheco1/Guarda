import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guardarNaFila } from '../fila/banco.ts'
import { guardarCopia } from '../offline/copia.ts'
import { montarOrcamento } from '../planejar/montarOrcamento.ts'
import {
  cartao,
  CATEGORIA_DO_SALARIO,
  conta,
  COPIA_VAZIA,
  fatura,
  MERCADO,
  meta,
  pagina,
  respostasPadrao,
  resumo,
  resumoDiario,
  resumoMensal,
  SALARIO,
  transacao,
  USUARIO,
  vencimento,
} from '../testes/dados.ts'
import { violacoesDeAcessibilidade } from '../testes/acessibilidade.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ANONIMO = { situacao: 'anonimo' } as const

describe('acessibilidade das telas (#154)', () => {
  beforeEach(() => {
    servidor.use(...respostasPadrao())
  })

  it('Lançar', async () => {
    renderizarApp('/')
    await screen.findByRole('button', { name: 'Mercado' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Lançar, na confirmação (#187)', async () => {
    servidor.use(
      http.post(`${API}/transacoes`, () =>
        HttpResponse.json(transacao(), { status: 201 }),
      ),
    )
    const { usuario } = renderizarApp('/')
    await usuario.click(await screen.findByRole('button', { name: 'Mercado' }))
    await usuario.type(screen.getByRole('textbox', { name: 'Valor' }), '5')
    await usuario.click(screen.getByRole('button', { name: 'Lançar despesa' }))
    await screen.findByRole('definition') // o saldo, que chega por último

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Mês, com lançamentos', async () => {
    servidor.use(
      http.get(`${API}/transacoes`, () =>
        HttpResponse.json(
          pagina(
            [
              transacao({ id: 'a', descricao: 'feira' }),
              transacao({
                id: 'b',
                categoria: {
                  id: SALARIO.id,
                  nome: SALARIO.nome,
                  tipo: SALARIO.tipo,
                  icone: SALARIO.icone,
                  cor: SALARIO.cor,
                },
              }),
            ],
            { temMais: true },
          ),
        ),
      ),
    )
    // Com gasto no mês, para o gráfico de gasto por dia (#189) aparecer, com a tabela aberta.
    servidor.use(
      http.get(`${API}/resumo/diario`, () =>
        HttpResponse.json(
          resumoDiario('2026-11-01', '2026-11-30', {
            '2026-11-03': 52.9,
            '2026-11-12': 180,
          }),
        ),
      ),
    )
    const { usuario } = renderizarApp('/mes')
    await screen.findByText('feira')
    await usuario.click(await screen.findByText('Ver dia a dia'))

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Mês com os valores escondidos (#188)', async () => {
    servidor.use(
      http.get(`${API}/transacoes`, () =>
        HttpResponse.json(pagina([transacao({ id: 'a', descricao: 'feira' })])),
      ),
    )
    const { usuario } = renderizarApp('/mes')
    await screen.findByText('feira')
    await usuario.click(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Mês no computador, com a navegação lateral e o link de pular (#161)', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )
    try {
      renderizarApp('/mes')
      await screen.findByText('Saldo do mês')

      expect(await violacoesDeAcessibilidade()).toEqual([])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('Cartões, com um atrasado e um arquivado (#406)', async () => {
    const atrasado = cartao()
    servidor.use(
      http.get(`${API}/cartoes`, () =>
        HttpResponse.json([
          {
            ...atrasado,
            faturaAPagar: { ...atrasado.faturaAPagar, situacao: 'ATRASADA' },
          },
          cartao({ id: 'antigo', apelido: 'Antigo', arquivado: true }),
        ]),
      ),
    )
    renderizarApp('/cartoes')
    await screen.findByRole('article', { name: 'Antigo' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Fatura paga que mudou depois (#408)', async () => {
    servidor.use(
      http.get(`${API}/cartoes/:id`, () => HttpResponse.json(cartao())),
      http.get(`${API}/cartoes/:id/faturas/:mes`, () =>
        HttpResponse.json(
          fatura({
            situacao: 'PAGA',
            pagaEm: '2027-01-04',
            totalPago: 500,
            mudouDepoisDePaga: true,
          }),
        ),
      ),
    )
    renderizarApp('/cartoes/x')
    await screen.findByText('Supermercado')

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Lançar no cartão, com as parcelas (#407)', async () => {
    servidor.use(
      http.get(`${API}/cartoes`, () => HttpResponse.json([cartao()])),
    )
    const { usuario } = renderizarApp('/')
    await usuario.click(await screen.findByRole('button', { name: 'Roxinho' }))

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Editar a compra inteira, com a confirmação aberta (#407)', async () => {
    const compra = {
      id: 'c',
      cartaoId: cartao().id,
      valor: 100,
      data: '2026-11-05',
      descricao: null,
      categoria: transacao().categoria,
      totalDeParcelas: 2,
      fatura: '2026-12',
      parcelas: [],
    }
    servidor.use(
      http.get(`${API}/cartoes`, () => HttpResponse.json([cartao()])),
      http.get(`${API}/cartoes/compras/c`, () => HttpResponse.json(compra)),
      http.get(`${API}/transacoes/x`, () =>
        HttpResponse.json(
          transacao({
            cartao: {
              id: cartao().id,
              apelido: 'Roxinho',
              cor: 'roxo',
              compraId: 'c',
              parcela: 1,
              totalDeParcelas: 2,
              fatura: '2026-12',
            },
          }),
        ),
      ),
    )
    const { usuario } = renderizarApp('/lancamentos/x')
    await usuario.click(
      await screen.findByRole('button', { name: 'A compra inteira' }),
    )
    await screen.findByLabelText('Fatura da primeira parcela')
    await usuario.click(
      screen.getByRole('button', { name: 'Excluir a compra inteira' }),
    )

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Editar cartão, com erros e a confirmação aberta (#406)', async () => {
    servidor.use(
      http.get(`${API}/cartoes/:id`, () => HttpResponse.json(cartao())),
    )
    const { usuario } = renderizarApp('/cartoes/x/editar')
    await usuario.clear(await screen.findByLabelText('Apelido do cartão'))
    await usuario.clear(screen.getByLabelText('Fecha no dia'))
    await usuario.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Arquivar cartão' }))

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Visão geral, com mais de um ano e a tabela aberta (#399)', async () => {
    const meses = Array.from(
      { length: 14 },
      (_, i): [string, number, number] => [
        `${i < 12 ? 2025 : 2026}-${String((i % 12) + 1).padStart(2, '0')}`,
        3000,
        1000 + i,
      ],
    )
    servidor.use(
      http.get(`${API}/resumo/mensal`, () =>
        HttpResponse.json(resumoMensal(meses)),
      ),
      http.get(`${API}/resumo`, () =>
        HttpResponse.json(
          resumo({
            despesas: [
              {
                id: MERCADO.id,
                nome: MERCADO.nome,
                icone: MERCADO.icone,
                cor: MERCADO.cor,
                total: 52.9,
                quantidade: 1,
                percentual: 100,
              },
            ],
          }),
        ),
      ),
    )
    const { usuario } = renderizarApp('/visao-geral?p=tudo')
    await screen.findByRole('link', { name: /Mercado/ })
    await usuario.click(screen.getByText('Ver os valores de cada mês'))

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Planejar, com e sem a folha do limite (#440)', async () => {
    const linha = { id: MERCADO.id, nome: 'Mercado', icone: 'car', cor: 'azul' }
    servidor.use(
      http.get(`${API}/orcamento/:mes`, ({ params }) =>
        HttpResponse.json(
          montarOrcamento(String(params.mes), [
            { ...linha, limite: 100, gasto: 90 },
            { ...linha, id: 'x', nome: 'Lazer', limite: 100, gasto: 120 },
          ]),
        ),
      ),
    )
    const { usuario } = renderizarApp('/planejar')
    const mercado = await screen.findByRole('button', { name: /^Mercado/ })
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(mercado)
    await screen.findByRole('dialog', { name: 'Limite de Mercado' })
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('as metas: em Planejar, a meta aberta e o formulário (#444)', async () => {
    const viagem = meta({ prazo: '2030-07' })
    servidor.use(
      http.get(`${API}/metas`, () =>
        HttpResponse.json([
          viagem,
          meta({ id: 'x', nome: 'Antiga', arquivada: true }),
        ]),
      ),
      http.get(`${API}/metas/:id`, () => HttpResponse.json(viagem)),
      http.get(`${API}/metas/:id/movimentos`, () =>
        HttpResponse.json([
          { id: '1', tipo: 'GUARDAR', valor: 1200, data: '2026-01-05' },
        ]),
      ),
    )
    const { usuario } = renderizarApp('/planejar')
    const link = await screen.findByRole('link', { name: /^Viagem/ })
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(link)
    await screen.findByText('Guardou')
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(screen.getByRole('link', { name: 'Editar a meta' }))
    await usuario.click(
      await screen.findByRole('button', { name: 'Excluir meta' }),
    )
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('guardar numa meta, a meta alcançada e o guardado no Mês (#445)', async () => {
    servidor.use(
      http.get(`${API}/metas/guardado`, () =>
        HttpResponse.json({ de: '', ate: '', guardado: 300, temMetas: true }),
      ),
      http.get(`${API}/metas/:id`, () => HttpResponse.json(meta())),
      http.get(`${API}/metas/:id/movimentos`, () => HttpResponse.json([])),
      http.post(`${API}/metas/:id/movimentos`, () =>
        HttpResponse.json(meta({ guardado: 3000 })),
      ),
    )
    const { usuario, roteador } = renderizarApp(`/planejar/metas/${meta().id}`)
    await usuario.click(await screen.findByRole('button', { name: 'Guardar' }))
    const folha = await screen.findByRole('dialog')
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.type(within(folha).getByLabelText('Quanto guardou'), '180000')
    await usuario.click(within(folha).getByRole('button', { name: 'Guardar' }))
    await screen.findByRole('heading', { name: 'Meta alcançada!' })
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await act(() => roteador.navigate('/mes'))
    await screen.findByRole('link', { name: /^Guardado nas metas/ })
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Mês vazio (#196)', async () => {
    renderizarApp('/mes')
    await screen.findByText(/^Nenhum lançamento em/)

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Buscar sem resultado (#196)', async () => {
    renderizarApp('/buscar?descricao=uber')
    await screen.findByText('Nada encontrado')

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Buscar, com o painel de filtros aberto', async () => {
    const { usuario } = renderizarApp('/buscar')
    await screen.findByText('Nenhum lançamento ainda')
    await usuario.click(screen.getByRole('button', { name: 'Filtros' }))
    await screen.findByRole('form', { name: 'Filtros' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Editar lançamento, com a confirmação de exclusão aberta', async () => {
    servidor.use(
      http.get(`${API}/transacoes/:id`, () =>
        HttpResponse.json(transacao({ id: 'a', descricao: 'feira' })),
      ),
    )
    const { usuario } = renderizarApp('/lancamentos/a')
    await screen.findByRole('button', { name: 'Mercado', pressed: true })
    await usuario.click(
      screen.getByRole('button', { name: 'Excluir lançamento' }),
    )

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Categorias, com e sem movimento no mês (#191)', async () => {
    servidor.use(
      http.get(`${API}/resumo`, () =>
        HttpResponse.json(
          resumo({
            despesas: [
              {
                id: MERCADO.id,
                nome: MERCADO.nome,
                icone: MERCADO.icone,
                cor: MERCADO.cor,
                total: 52.9,
                quantidade: 1,
                percentual: 100,
              },
            ],
          }),
        ),
      ),
    )
    renderizarApp('/categorias')
    await screen.findByRole('region', { name: 'Com gastos no mês' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Categorias, com a folha de editar aberta (#192)', async () => {
    const { usuario } = renderizarApp('/categorias')
    await usuario.click(
      await screen.findByRole('button', { name: 'Editar Transporte' }),
    )
    await screen.findByRole('dialog', { name: 'Editar categoria' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Conta, com o perfil e os números (#194)', async () => {
    renderizarApp('/conta')
    await screen.findByRole('heading', { level: 1, name: 'Conta' })
    await screen.findByText('42')

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Entrar', async () => {
    renderizarApp('/entrar', ANONIMO)
    await screen.findByRole('heading', { level: 1, name: 'Entrar' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Conta, com a folha de editar o perfil aberta (#194)', async () => {
    const { usuario } = renderizarApp('/conta')
    await usuario.click(
      await screen.findByRole('button', { name: 'Editar perfil' }),
    )
    await screen.findByRole('dialog', { name: 'Editar perfil' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Trocar senha (#194)', async () => {
    renderizarApp('/conta/senha')
    await screen.findByRole('heading', { level: 1, name: 'Trocar senha' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Pedir o nome (#194)', async () => {
    servidor.use(
      http.get(`${API}/eu`, () =>
        HttpResponse.json({ ...USUARIO, nome: null }),
      ),
    )
    renderizarApp('/', {
      situacao: 'logado',
      usuario: { ...USUARIO, nome: null },
      confirmada: true,
    })
    await screen.findByRole('heading', {
      level: 1,
      name: 'Como podemos te chamar?',
    })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Exportar meus dados (#269)', async () => {
    renderizarApp('/conta/exportar')
    await screen.findByRole('heading', {
      level: 1,
      name: 'Exportar meus dados',
    })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Dados neste aparelho, com a cópia e a confirmação de apagar aberta (#340)', async () => {
    await guardarCopia({ ...COPIA_VAZIA, contas: [conta()] })
    const { usuario } = renderizarApp('/conta/aparelho')
    await screen.findByText(/^Atualizado /)

    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(
      screen.getByRole('button', { name: 'Apagar dados deste aparelho' }),
    )
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Mês sem internet, com a faixa e um lançamento aguardando envio (#336, #337)', async () => {
    await guardarCopia({
      ...COPIA_VAZIA,
      transacoes: [transacao({ id: 'a', data: '2026-12-08' })],
    })
    await guardarNaFila({
      id: 'pendente',
      valor: 10,
      data: '2026-12-09',
      categoriaId: MERCADO.id,
    })
    servidor.use(
      http.get(`${API}/eu`, () => HttpResponse.error()),
      http.get(`${API}/eu/copia-offline`, () => HttpResponse.error()),
      http.post(`${API}/transacoes`, () => HttpResponse.error()),
      http.get(`${API}/transacoes`, () => HttpResponse.error()),
      http.get(`${API}/saldo`, () => HttpResponse.error()),
      http.get(`${API}/resumo`, () => HttpResponse.error()),
      http.get(`${API}/resumo/diario`, () => HttpResponse.error()),
      http.get(`${API}/contas/vencimentos`, () => HttpResponse.error()),
    )
    renderizarApp('/mes?m=2026-12')
    await screen.findByText(/Sem internet · dados de/)
    await screen.findByText('Aguardando envio')

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Importar extrato (#277)', async () => {
    renderizarApp('/conta/importar')
    await screen.findByRole('heading', { level: 1, name: 'Importar extrato' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Como baixar o extrato do banco, com todos os blocos abertos (#401)', async () => {
    renderizarApp('/conta/importar/como-baixar')
    // O jsdom não fecha os outros `details` do mesmo nome: dá para conferir todos juntos.
    for (const bloco of document.querySelectorAll('details')) bloco.open = true

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Importar extrato: indicar as colunas de um CSV desconhecido (#277)', async () => {
    servidor.use(
      http.post(`${API}/importacoes/previa`, () =>
        HttpResponse.json(
          {
            title: 'CSV não reconhecido',
            status: 422,
            detail: 'Não reconhecemos o formato deste CSV.',
            primeirasLinhas: [
              ['Data', 'Histórico', 'Valor'],
              ['03/11/2026', 'PADARIA', '-12,50'],
            ],
          },
          { status: 422 },
        ),
      ),
    )
    const { usuario } = renderizarApp('/conta/importar')
    await usuario.upload(
      screen.getByLabelText(/Escolher arquivo/),
      new File(['Data;Histórico'], 'banco.csv'),
    )
    await screen.findByRole('heading', { level: 1, name: 'Indicar as colunas' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Importar extrato: revisão, folha de categoria e conclusão (#278)', async () => {
    servidor.use(
      http.post(`${API}/importacoes/previa`, () =>
        HttpResponse.json({
          origem: 'Nubank (conta)',
          de: '2026-11-01',
          ate: '2026-11-15',
          lancamentos: [
            {
              data: '2026-11-15',
              descricao: 'FEIRA',
              valor: 63.1,
              tipo: 'DESPESA',
              categoriaSugerida: MERCADO,
              situacao: 'NOVO',
            },
            {
              data: '2026-11-01',
              descricao: 'NETFLIX',
              valor: 39.9,
              tipo: 'DESPESA',
              categoriaSugerida: MERCADO,
              situacao: 'JA_IMPORTADO',
            },
          ],
        }),
      ),
      http.post(`${API}/importacoes`, () =>
        HttpResponse.json(
          { salvos: 1, ignorados: 0, receitas: 0, despesas: 63.1 },
          { status: 201 },
        ),
      ),
    )
    const { usuario } = renderizarApp('/conta/importar')
    await usuario.upload(
      screen.getByLabelText(/Escolher arquivo/),
      new File(['<OFX></OFX>'], 'extrato.ofx'),
    )
    await screen.findByRole('heading', {
      level: 1,
      name: 'Revisar lançamentos',
    })
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(
      screen.getByRole('button', {
        name: 'Categoria de FEIRA: Mercado. Trocar',
      }),
    )
    await screen.findByRole('button', { name: 'Transporte' })
    expect(await violacoesDeAcessibilidade()).toEqual([])
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))

    await usuario.click(
      screen.getByRole('button', { name: 'Trocar o arquivo' }),
    )
    expect(await violacoesDeAcessibilidade()).toEqual([])
    await usuario.click(
      screen.getByRole('button', { name: 'Continuar revisando' }),
    )

    await usuario.click(
      screen.getByRole('button', { name: 'Salvar 1 lançamento' }),
    )
    await screen.findByRole('heading', {
      level: 1,
      name: 'Importação concluída',
    })
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Seus dados e privacidade, com a confirmação de excluir aberta (#217)', async () => {
    const { usuario } = renderizarApp('/conta/privacidade')
    await usuario.click(
      screen.getByRole('button', { name: 'Excluir minha conta' }),
    )

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Contas, com as contas agrupadas (#305)', async () => {
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () =>
        HttpResponse.json([
          vencimento({ vencimento: '2020-01-05', situacao: 'ATRASADA' }),
          vencimento({
            contaId: 'salario',
            descricao: 'Salário',
            vencimento: '2099-01-10',
            categoria: CATEGORIA_DO_SALARIO,
          }),
        ]),
      ),
    )
    renderizarApp('/contas')
    await screen.findByRole('heading', { name: 'Atrasadas' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Contas, com a folha de pagar aberta e com erro (#307)', async () => {
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () =>
        HttpResponse.json([vencimento({ vencimento: '2099-01-10' })]),
      ),
    )
    const { usuario } = renderizarApp('/contas')
    await usuario.click(
      await screen.findByRole('button', { name: /^Internet/ }),
    )
    await usuario.clear(screen.getByRole('textbox', { name: 'Valor pago' }))
    await usuario.click(
      screen.getByRole('button', { name: 'Confirmar pagamento' }),
    )

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Contas, com a folha de um pagamento feito (#307)', async () => {
    servidor.use(
      http.get(`${API}/contas/vencimentos`, () =>
        HttpResponse.json([
          vencimento({
            vencimento: '2020-01-10',
            situacao: 'PAGA',
            pagamento: { transacaoId: 't1', valor: 99.9, data: '2020-01-10' },
          }),
        ]),
      ),
    )
    const { usuario } = renderizarApp('/contas')
    await usuario.click(
      await screen.findByRole('button', { name: 'Concluídas' }),
    )
    await usuario.click(screen.getByRole('button', { name: /^Internet/ }))
    await screen.findByRole('dialog', { name: 'Internet' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Nova conta, parcelada e com os erros dos campos e do boleto (#305, #306)', async () => {
    const { usuario } = renderizarApp('/contas/nova')
    await screen.findByRole('button', { name: 'Mercado' })
    await usuario.type(
      screen.getByLabelText('Tem o boleto? Cole o código (opcional)'),
      '123',
    )
    await usuario.click(screen.getByRole('radio', { name: 'Parcelada' }))
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Nova conta de todo mês com fim, com e sem erro (#400)', async () => {
    const { usuario } = renderizarApp('/contas/nova')
    await screen.findByRole('button', { name: 'Mercado' })
    await usuario.click(screen.getByRole('radio', { name: 'Alguns meses' }))
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.clear(
      screen.getByRole('textbox', { name: 'Por quantos meses?' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Salvar conta' }))
    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Editar conta, com a confirmação de excluir aberta (#305)', async () => {
    servidor.use(
      http.get(`${API}/contas/:id`, () => HttpResponse.json(conta())),
    )
    const { usuario } = renderizarApp('/contas/id-da-conta')
    await usuario.click(
      await screen.findByRole('button', { name: 'Excluir conta' }),
    )

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Criar conta', async () => {
    renderizarApp('/criar-conta', ANONIMO)
    await screen.findByRole('heading', { level: 1 })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Confira seu e-mail, pedindo o e-mail (#364)', async () => {
    renderizarApp('/confira-seu-email', ANONIMO)
    await screen.findByRole('heading', { level: 1 })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Confirmar e-mail, com o link vencido (#364)', async () => {
    servidor.use(
      http.post(`${API}/auth/confirmar-email`, () =>
        HttpResponse.json({ title: 'Link vencido' }, { status: 410 }),
      ),
    )
    const { usuario } = renderizarApp('/confirmar-email#abc', ANONIMO)
    expect(await violacoesDeAcessibilidade()).toEqual([])

    await usuario.click(
      screen.getByRole('button', { name: 'Confirmar meu e-mail' }),
    )
    await screen.findByRole('heading', { level: 1, name: 'Link vencido' })

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Esqueci a senha, com o aviso de enviado (#365)', async () => {
    servidor.use(
      http.post(
        `${API}/auth/esqueci-a-senha`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    )
    const { usuario } = renderizarApp('/esqueci-a-senha', ANONIMO)
    await usuario.type(screen.getByLabelText('E-mail'), 'ana@email.com')
    await usuario.click(screen.getByRole('button', { name: 'Enviar link' }))
    await screen.findByText(/Se houver uma conta/)

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it('Criar senha nova, com os erros na tela (#365)', async () => {
    const { usuario } = renderizarApp('/nova-senha#abc', ANONIMO)
    await usuario.click(screen.getByRole('button', { name: 'Trocar senha' }))
    await screen.findByText('Use ao menos 8 caracteres.')

    expect(await violacoesDeAcessibilidade()).toEqual([])
  })

  it.each(['/privacidade', '/termos'])(
    '%s, sem login (#367)',
    async (endereco) => {
      renderizarApp(endereco, ANONIMO)
      await screen.findByRole('heading', { level: 1 })

      expect(await violacoesDeAcessibilidade()).toEqual([])
    },
  )

  // Revisão do M9 (#312): as telas novas do calendário e o cartão do Mês.
  describe('contas no calendário e no Mês (#312)', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 11, 7, 10, 0))
      servidor.use(
        http.get(`${API}/contas/vencimentos`, () =>
          HttpResponse.json([
            vencimento({ vencimento: '2026-12-05', situacao: 'ATRASADA' }),
            vencimento({
              contaId: 'luz',
              descricao: 'Luz',
              vencimento: '2026-12-07',
            }),
            vencimento({
              contaId: 'salario',
              descricao: 'Salário',
              vencimento: '2026-12-10',
              categoria: CATEGORIA_DO_SALARIO,
            }),
          ]),
        ),
      )
    })
    afterEach(() => vi.useRealTimers())

    it('Mês, com o cartão Próximas contas (#308)', async () => {
      renderizarApp('/mes')
      const titulo = await screen.findByRole('heading', {
        name: 'Próximas contas',
      })
      await within(titulo.closest('section')!).findAllByRole('listitem')

      expect(await violacoesDeAcessibilidade()).toEqual([])
    })

    it('Contas no calendário, com um dia escolhido (#309)', async () => {
      const { usuario } = renderizarApp('/contas')
      await usuario.click(
        await screen.findByRole('button', { name: 'Calendário' }),
      )
      await usuario.click(
        await screen.findByRole('button', {
          name: '5 de dezembro, 1 conta atrasada',
        }),
      )

      expect(await violacoesDeAcessibilidade()).toEqual([])
    })

    it('Adicionar ao calendário, com a prévia (#310)', async () => {
      renderizarApp('/contas/calendario')
      await screen.findByRole('heading', {
        name: 'Como aparece no calendário',
      })
      await screen.findByText(/^Pagar Luz · R\$/)

      expect(await violacoesDeAcessibilidade()).toEqual([])
    })
  })
})
