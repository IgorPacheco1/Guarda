import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  ConfirmacaoDaImportacao,
  LinhaDaPrevia,
  PreviaDaImportacao,
} from '../api/tipos.ts'
import {
  CATEGORIAS,
  MERCADO,
  respostasPadrao,
  SALARIO,
  TRANSPORTE,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'
import { esperarFoco } from '../testes/foco.ts'

const ID_A = 'a'.repeat(64)
const ID_B = 'b'.repeat(64)
const ID_C = 'c'.repeat(64)

function linha(dados: Partial<LinhaDaPrevia>): LinhaDaPrevia {
  return {
    data: '2026-11-10',
    descricao: 'PADARIA',
    valor: 10,
    tipo: 'DESPESA',
    categoriaSugerida: TRANSPORTE,
    situacao: 'NOVO',
    ...dados,
  }
}

const PREVIA: PreviaDaImportacao = {
  origem: 'Nubank (conta)',
  de: '2026-10-28',
  ate: '2026-11-20',
  deCartao: false,
  lancamentos: [
    linha({ descricao: 'PADARIA', valor: 12.5, idExterno: ID_A }),
    linha({
      data: '2026-11-20',
      descricao: 'Padaria ',
      valor: 8,
      idExterno: ID_B,
    }),
    linha({
      data: '2026-10-28',
      descricao: 'SALARIO',
      valor: 4800,
      tipo: 'RECEITA',
      categoriaSugerida: SALARIO,
      idExterno: ID_C,
    }),
    linha({
      data: '2026-11-15',
      descricao: 'FEIRA',
      valor: 63.1,
      categoriaSugerida: MERCADO,
      situacao: 'TALVEZ_JA_LANCADO',
      parecido: {
        id: 'p1',
        data: '2026-11-15',
        valor: 63.1,
        descricao: 'Feira de sábado',
        categoria: 'Mercado',
      },
    }),
    linha({
      data: '2026-11-01',
      descricao: 'NETFLIX',
      valor: 39.9,
      situacao: 'JA_IMPORTADO',
      idExterno: 'd'.repeat(64),
    }),
  ],
}

/** Guarda o que chegou na confirmação e responde com `resposta`. */
function aoConfirmar(
  resposta: () => Response = () =>
    HttpResponse.json(
      {
        salvos: 3,
        ignorados: 0,
        levadosParaOCartao: 0,
        receitas: 4800,
        despesas: 20.5,
      },
      { status: 201 },
    ),
) {
  const recebidos: ConfirmacaoDaImportacao[] = []
  servidor.use(
    http.post(`${API}/importacoes`, async ({ request }) => {
      recebidos.push((await request.json()) as ConfirmacaoDaImportacao)
      await delay(20)
      return resposta()
    }),
  )
  return recebidos
}

/** Abre a importação e chega na revisão com a prévia acima. */
async function chegarNaRevisao(previa: PreviaDaImportacao = PREVIA) {
  servidor.use(
    http.post(`${API}/importacoes/previa`, () => HttpResponse.json(previa)),
  )
  const tela = renderizarApp('/conta/importar')
  await tela.usuario.upload(
    screen.getByLabelText(/Escolher arquivo/),
    new File(['<OFX></OFX>'], 'extrato.ofx'),
  )
  await screen.findByRole('heading', { level: 1, name: 'Revisar lançamentos' })
  return tela
}

function lista() {
  return screen.getByRole('list', { name: 'Lançamentos do extrato' })
}

function caixa(nome: string) {
  return within(lista()).getByRole('checkbox', { name: new RegExp(nome) })
}

describe('Importar extrato: revisar e salvar (#278)', () => {
  beforeEach(() => servidor.use(...respostasPadrao()))

  it('mostra os lançamentos com os novos marcados e os possíveis duplicados desmarcados, com o motivo', async () => {
    await chegarNaRevisao()

    expect(within(lista()).getAllByRole('listitem')).toHaveLength(5)
    expect(caixa('PADARIA')).toBeChecked()
    expect(caixa('SALARIO')).toBeChecked()
    expect(caixa('FEIRA')).not.toBeChecked()
    expect(caixa('NETFLIX')).not.toBeChecked()
    expect(caixa('FEIRA')).toHaveAccessibleDescription(
      // O Intl põe um espaço que não quebra entre o "R$" e o número.
      /^Talvez já lançado: "Feira de sábado", 15\/11\/2026, R\$\s63,10\.$/,
    )
    expect(caixa('NETFLIX')).toHaveAccessibleDescription(
      'Já importado de outro extrato. Se marcar, ele é ignorado ao salvar.',
    )
    expect(within(lista()).getByText('+ R$ 4.800,00')).toBeInTheDocument()
    expect(within(lista()).getByText('− R$ 12,50')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Salvar 3 lançamentos' }),
    ).toBeEnabled()
  })

  it('filtra entre todos, só os novos e os que pedem revisão, sem perder o que foi marcado', async () => {
    const { usuario } = await chegarNaRevisao()

    expect(screen.getByRole('button', { name: 'Todos (5)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await usuario.click(screen.getByRole('button', { name: 'Revisar (2)' }))
    expect(within(lista()).getAllByRole('listitem')).toHaveLength(2)
    await usuario.click(caixa('FEIRA'))

    await usuario.click(screen.getByRole('button', { name: 'Novos (3)' }))
    expect(within(lista()).getAllByRole('listitem')).toHaveLength(3)
    expect(within(lista()).queryByText('FEIRA')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Salvar 4 lançamentos' }),
    ).toBeInTheDocument()
  })

  it('sem nada para revisar, o filtro "Revisar" diz que está tudo novo', async () => {
    const { usuario } = await chegarNaRevisao({
      ...PREVIA,
      lancamentos: [PREVIA.lancamentos[0]],
    })

    await usuario.click(screen.getByRole('button', { name: 'Revisar (0)' }))
    expect(
      screen.getByText('Nenhum lançamento parece repetido. Tudo novo!'),
    ).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Novos (1)' }))
    expect(
      screen.getByRole('button', { name: 'Salvar 1 lançamento' }),
    ).toBeInTheDocument()
  })

  it('tudo já importado: "Novos" fica vazio e o botão pede para marcar ao menos um', async () => {
    const { usuario } = await chegarNaRevisao({
      ...PREVIA,
      lancamentos: [PREVIA.lancamentos[4]],
    })

    await usuario.click(screen.getByRole('button', { name: 'Novos (0)' }))
    expect(
      screen.getByText(
        'Todos os lançamentos deste extrato já parecem estar no app.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Salvar 0 lançamentos' }),
    ).toBeDisabled()
    expect(
      screen.getByText('Marque ao menos um lançamento para salvar.'),
    ).toBeInTheDocument()
  })

  it('troca a categoria e usa nos outros com a mesma descrição', async () => {
    const { usuario } = await chegarNaRevisao()

    await usuario.click(
      screen.getByRole('button', {
        name: 'Categoria de PADARIA: Transporte. Trocar',
      }),
    )
    const folha = screen.getByRole('dialog', { name: 'Categoria' })
    // Só as categorias do tipo do lançamento (despesa).
    const opcoes = within(folha).getAllByRole('button', {
      name: /^(Mercado|Transporte|Salário)$/,
    })
    expect(opcoes.map((b) => b.textContent)).toEqual(['Mercado', 'Transporte'])
    expect(
      within(folha).getByRole('button', { name: 'Transporte' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(folha).getByRole('checkbox', {
        name: 'Usar também no outro lançamento com esta descrição',
      }),
    ).toBeChecked()

    await usuario.click(within(folha).getByRole('button', { name: 'Mercado' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await esperarFoco(() =>
      screen.getByRole('button', {
        name: 'Categoria de PADARIA: Mercado. Trocar',
      }),
    )
    expect(
      screen.getByRole('button', {
        name: 'Categoria de Padaria: Mercado. Trocar',
      }),
    ).toBeInTheDocument()
  })

  it('desmarcando "usar também", troca só a categoria daquele lançamento', async () => {
    const { usuario } = await chegarNaRevisao()

    await usuario.click(
      screen.getByRole('button', {
        name: 'Categoria de PADARIA: Transporte. Trocar',
      }),
    )
    const folha = screen.getByRole('dialog', { name: 'Categoria' })
    await usuario.click(within(folha).getByRole('checkbox'))
    await usuario.click(within(folha).getByRole('button', { name: 'Mercado' }))

    expect(
      screen.getByRole('button', {
        name: 'Categoria de Padaria: Transporte. Trocar',
      }),
    ).toBeInTheDocument()
  })

  it('a folha fecha com "Cancelar" sem trocar nada; sem outros iguais, não oferece "usar também"', async () => {
    const { usuario } = await chegarNaRevisao()

    await usuario.click(
      screen.getByRole('button', {
        name: 'Categoria de SALARIO: Salário. Trocar',
      }),
    )
    const folha = screen.getByRole('dialog', { name: 'Categoria' })
    expect(within(folha).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(
      within(folha).getByRole('list', { name: 'Categorias de receita' }),
    ).toBeInTheDocument()
    await usuario.click(within(folha).getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('se as categorias não carregarem, a folha avisa e deixa tentar de novo', async () => {
    let falhar = true
    servidor.use(
      http.get(`${API}/categorias`, () =>
        falhar
          ? HttpResponse.json(
              { status: 500, title: 'Erro', detail: 'Falhou.' },
              { status: 500 },
            )
          : HttpResponse.json(CATEGORIAS),
      ),
    )
    const { usuario } = await chegarNaRevisao()

    await usuario.click(
      screen.getByRole('button', {
        name: 'Categoria de NETFLIX: Transporte. Trocar',
      }),
    )
    const folha = screen.getByRole('dialog', { name: 'Categoria' })
    expect(await within(folha).findByRole('alert')).toHaveTextContent('Falhou.')
    falhar = false
    await usuario.click(
      within(folha).getByRole('button', { name: 'Tentar de novo' }),
    )

    expect(
      await within(folha).findByRole('button', { name: 'Mercado' }),
    ).toBeInTheDocument()
  })

  it('salva só os marcados, com a categoria escolhida, e mostra a conclusão', async () => {
    const recebidos = aoConfirmar()
    const { usuario, roteador } = await chegarNaRevisao()
    await usuario.click(caixa('NETFLIX'))
    await usuario.click(caixa('SALARIO'))
    await usuario.click(
      screen.getByRole('button', {
        name: 'Categoria de PADARIA: Transporte. Trocar',
      }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Mercado' }))

    await usuario.click(
      screen.getByRole('button', { name: 'Salvar 3 lançamentos' }),
    )

    expect(screen.getByRole('button', { name: 'Salvando…' })).toBeDisabled()
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Importação concluída',
      }),
    ).toBeInTheDocument()
    expect(recebidos).toEqual([
      {
        lancamentos: [
          {
            valor: 12.5,
            data: '2026-11-10',
            descricao: 'PADARIA',
            categoriaId: MERCADO.id,
            idExterno: ID_A,
          },
          {
            valor: 8,
            data: '2026-11-20',
            descricao: 'Padaria ',
            categoriaId: MERCADO.id,
            idExterno: ID_B,
          },
          {
            valor: 39.9,
            data: '2026-11-01',
            descricao: 'NETFLIX',
            categoriaId: TRANSPORTE.id,
            idExterno: 'd'.repeat(64),
          },
        ],
      },
    ])
    expect(screen.getByRole('status')).toHaveTextContent('3 lançamentos salvos')
    await esperarFoco(() => screen.getByRole('status'))
    expect(screen.getByText('+ R$ 4.800,00')).toBeInTheDocument()
    expect(screen.getByText('− R$ 20,50')).toBeInTheDocument()
    expect(screen.queryByText(/ignorad/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Passo/)).not.toBeInTheDocument()

    // "Ver no Mês" abre o mês do lançamento mais recente salvo, sem perguntar nada.
    await usuario.click(screen.getByRole('link', { name: 'Ver no Mês' }))
    expect(roteador.state.location.pathname).toBe('/mes')
    expect(roteador.state.location.search).toBe('?m=2026-11')
  })

  it('a conclusão conta os ignorados e fala no singular; "Importar outro extrato" recomeça', async () => {
    aoConfirmar(() =>
      HttpResponse.json(
        {
          salvos: 1,
          ignorados: 1,
          levadosParaOCartao: 0,
          receitas: 0,
          despesas: 12.5,
        },
        { status: 201 },
      ),
    )
    const { usuario } = await chegarNaRevisao()

    await usuario.click(
      screen.getByRole('button', { name: 'Salvar 3 lançamentos' }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      '1 lançamento salvo',
    )
    expect(
      screen.getByText('1 já tinha sido importado e foi ignorado.'),
    ).toBeInTheDocument()
    await usuario.click(
      screen.getByRole('button', { name: 'Importar outro extrato' }),
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Importar extrato' }),
    ).toBeInTheDocument()
  })

  it('a conclusão com vários ignorados fala no plural', async () => {
    aoConfirmar(() =>
      HttpResponse.json(
        { salvos: 0, ignorados: 3, receitas: 0, despesas: 0 },
        { status: 201 },
      ),
    )
    const { usuario } = await chegarNaRevisao()

    await usuario.click(
      screen.getByRole('button', { name: 'Salvar 3 lançamentos' }),
    )

    expect(
      await screen.findByText('3 já tinham sido importados e foram ignorados.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('0 lançamentos salvos')
  })

  it('se salvar falhar, mostra a mensagem e deixa tentar de novo', async () => {
    aoConfirmar(() =>
      HttpResponse.json(
        {
          status: 400,
          title: 'Dados inválidos',
          detail: 'O lançamento 2 tem uma data fora do período aceito.',
        },
        { status: 400 },
      ),
    )
    const { usuario } = await chegarNaRevisao()

    await usuario.click(
      screen.getByRole('button', { name: 'Salvar 3 lançamentos' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O lançamento 2 tem uma data fora do período aceito.',
    )
    expect(
      screen.getByRole('button', { name: 'Salvar 3 lançamentos' }),
    ).toBeEnabled()
  })

  it('sem internet ao salvar, diz que a importação precisa de conexão', async () => {
    servidor.use(http.post(`${API}/importacoes`, () => HttpResponse.error()))
    const { usuario } = await chegarNaRevisao()

    await usuario.click(
      screen.getByRole('button', { name: 'Salvar 3 lançamentos' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sem conexão. A importação precisa de internet',
    )
  })

  describe('sair sem salvar', () => {
    it('pergunta antes de sair para outra tela; "Continuar revisando" fica', async () => {
      const { usuario, roteador } = await chegarNaRevisao()

      await usuario.click(screen.getAllByRole('link', { name: 'Mês' })[0])

      const pergunta = screen.getByRole('alertdialog', {
        name: 'Sair sem salvar?',
      })
      await esperarFoco(() =>
        within(pergunta).getByRole('button', { name: 'Continuar revisando' }),
      )
      await usuario.click(
        within(pergunta).getByRole('button', { name: 'Continuar revisando' }),
      )

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(roteador.state.location.pathname).toBe('/conta/importar')
      expect(caixa('PADARIA')).toBeChecked()
    })

    it('"Sair sem salvar" segue para a outra tela', async () => {
      const { usuario, roteador } = await chegarNaRevisao()

      await usuario.click(screen.getAllByRole('link', { name: 'Mês' })[0])
      await usuario.click(
        screen.getByRole('button', { name: 'Sair sem salvar' }),
      )

      expect(roteador.state.location.pathname).toBe('/mes')
    })

    it('"Trocar o arquivo" também pergunta', async () => {
      const { usuario } = await chegarNaRevisao()

      await usuario.click(
        screen.getByRole('button', { name: 'Trocar o arquivo' }),
      )
      await usuario.click(
        screen.getByRole('button', { name: 'Continuar revisando' }),
      )
      expect(
        screen.getByRole('heading', { level: 1, name: 'Revisar lançamentos' }),
      ).toBeInTheDocument()

      await usuario.click(
        screen.getByRole('button', { name: 'Trocar o arquivo' }),
      )
      await usuario.click(
        screen.getByRole('button', { name: 'Sair sem salvar' }),
      )
      expect(
        screen.getByRole('heading', { level: 1, name: 'Importar extrato' }),
      ).toBeInTheDocument()
    })

    it('fechar ou recarregar a aba na revisão pede confirmação ao navegador', async () => {
      await chegarNaRevisao()

      const evento = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(evento)

      expect(evento.defaultPrevented).toBe(true)
    })

    it('depois de salvar, sai sem perguntar', async () => {
      aoConfirmar()
      const { usuario, roteador } = await chegarNaRevisao()
      await usuario.click(
        screen.getByRole('button', { name: 'Salvar 3 lançamentos' }),
      )
      await screen.findByRole('heading', {
        level: 1,
        name: 'Importação concluída',
      })

      // O aviso de saída sai num efeito, logo depois de a tela de concluída aparecer: no CI, mais
      // lento, o evento chegava antes disso às vezes. Esperar deixa o teste estável.
      await waitFor(() => {
        const evento = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(evento)
        expect(evento.defaultPrevented).toBe(false)
      })
      await usuario.click(
        screen.getByRole('link', { name: 'Voltar para a Conta' }),
      )
      expect(roteador.state.location.pathname).toBe('/conta')
    })
  })
})
