import { screen, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { PreviaDaImportacao } from '../api/tipos.ts'
import { letraDaColuna, palpiteDasColunas } from '../importacao/colunas.ts'
import { lerFormulario, type CampoRecebido } from '../testes/formulario.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const PREVIA: PreviaDaImportacao = {
  origem: 'Nubank (conta)',
  de: '2026-11-02',
  ate: '2026-11-28',
  lancamentos: [
    {
      data: '2026-11-02',
      descricao: 'PADARIA',
      valor: 12.5,
      tipo: 'DESPESA',
      categoriaSugerida: {
        id: 'c1',
        nome: 'Alimentação fora',
        tipo: 'DESPESA',
        sistema: true,
        icone: 'utensils',
        cor: 'laranja',
      },
      situacao: 'NOVO',
      idExterno: 'a'.repeat(64),
    },
    {
      data: '2026-11-28',
      descricao: 'SALARIO',
      valor: 4800,
      tipo: 'RECEITA',
      categoriaSugerida: {
        id: 'c2',
        nome: 'Salário',
        tipo: 'RECEITA',
        sistema: true,
        icone: 'wallet',
        cor: 'menta',
      },
      situacao: 'NOVO',
      idExterno: 'b'.repeat(64),
    },
  ],
}

const PRIMEIRAS_LINHAS = [
  ['Lançamento', 'Histórico', 'Valor (R$)', 'Saldo'],
  ['03/11/2026', 'PADARIA', '-12,50', '987,50'],
  ['05/11/2026', 'PIX RECEBIDO', '100,00', '1087,50'],
]

function problema(status: number, detail: string, extra = {}) {
  return HttpResponse.json(
    { title: 'Erro', status, detail, ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

/** Guarda o que chegou na prévia: o arquivo e os campos das colunas. */
function aoReceberPrevia(
  responder: () => Response = () => HttpResponse.json(PREVIA),
) {
  const recebidos: Map<string, CampoRecebido>[] = []
  servidor.use(
    http.post(`${API}/importacoes/previa`, async ({ request }) => {
      recebidos.push(await lerFormulario(request))
      await delay(20)
      return responder()
    }),
  )
  return recebidos
}

function extrato(conteudo = '<OFX></OFX>', nome = 'extrato.ofx') {
  return new File([conteudo], nome, { type: 'application/octet-stream' })
}

function campoDoArquivo() {
  return screen.getByLabelText(/Escolher arquivo/)
}

describe('Importar extrato: escolher o arquivo e indicar as colunas (#277)', () => {
  it('a Conta tem "Importar extrato" em "Seus dados", que leva à tela de importar', async () => {
    const { usuario, roteador } = renderizarApp('/conta')

    await usuario.click(screen.getByRole('link', { name: /^Importar extrato/ }))

    expect(roteador.state.location.pathname).toBe('/conta/importar')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Importar extrato' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Passo 1 de 2')).toBeInTheDocument()
    expect(screen.getByText('CSV do Nubank')).toBeInTheDocument()
    expect(
      screen.getByText('Como baixar o extrato do Nubank'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Voltar para a Conta' }),
    ).toHaveAttribute('href', '/conta')
  })

  it('ao escolher o arquivo, manda para a prévia e segue para a revisão', async () => {
    const recebidos = aoReceberPrevia()
    const { usuario } = renderizarApp('/conta/importar')

    await usuario.upload(campoDoArquivo(), extrato())

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Lendo o extrato…',
    )
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Revisar lançamentos',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('Passo 2 de 2')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Nubank (conta) · 02/11/2026 a 28/11/2026 · 2 lançamentos',
      ),
    ).toBeInTheDocument()
    // Um envio só, com o arquivo e sem colunas (o servidor reconhece o formato sozinho).
    expect(recebidos).toHaveLength(1)
    expect(recebidos[0].get('arquivo')).toEqual({
      texto: '<OFX></OFX>',
      arquivo: 'extrato.ofx',
    })
    expect(recebidos[0].has('colunaData')).toBe(false)
  })

  it('com um lançamento só no mesmo dia, o resumo fala no singular', async () => {
    aoReceberPrevia(() =>
      HttpResponse.json({
        ...PREVIA,
        de: '2026-11-02',
        ate: '2026-11-02',
        lancamentos: [PREVIA.lancamentos[0]],
      }),
    )
    const { usuario } = renderizarApp('/conta/importar')

    await usuario.upload(campoDoArquivo(), extrato())

    expect(
      await screen.findByText('Nubank (conta) · 02/11/2026 · 1 lançamento'),
    ).toBeInTheDocument()
  })

  it('"Trocar o arquivo" volta para o primeiro passo', async () => {
    aoReceberPrevia()
    const { usuario } = renderizarApp('/conta/importar')
    await usuario.upload(campoDoArquivo(), extrato())
    await screen.findByRole('heading', {
      level: 1,
      name: 'Revisar lançamentos',
    })

    await usuario.click(
      screen.getByRole('button', { name: 'Trocar o arquivo' }),
    )

    expect(
      screen.getByRole('heading', { level: 1, name: 'Importar extrato' }),
    ).toBeInTheDocument()
  })

  it('arquivo vazio ou acima de 2 MB é recusado aqui mesmo, sem gastar um envio', async () => {
    const recebidos = aoReceberPrevia()
    const { usuario } = renderizarApp('/conta/importar')

    await usuario.upload(campoDoArquivo(), extrato(''))
    expect(screen.getByRole('alert')).toHaveTextContent('O arquivo está vazio.')

    await usuario.upload(
      campoDoArquivo(),
      extrato('x'.repeat(2 * 1024 * 1024 + 1)),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'O extrato pode ter até 2 MB. Baixe um período menor no app do banco.',
    )
    expect(recebidos).toHaveLength(0)
  })

  it.each([
    [415, 'Envie um extrato em OFX ou CSV.'],
    [400, 'O extrato está com problema. Baixe de novo no app do banco.'],
    [429, 'Você já enviou muitos extratos. Tente de novo em uma hora.'],
  ])(
    'mostra a mensagem do servidor quando a prévia dá %i',
    async (status, detalhe) => {
      aoReceberPrevia(() => problema(status, detalhe))
      const { usuario } = renderizarApp('/conta/importar')

      await usuario.upload(campoDoArquivo(), extrato())

      expect(await screen.findByRole('alert')).toHaveTextContent(detalhe)
      expect(
        screen.getByRole('heading', { level: 1, name: 'Importar extrato' }),
      ).toBeInTheDocument()
    },
  )

  it('sem conexão, diz que a importação precisa de internet', async () => {
    servidor.use(
      http.post(`${API}/importacoes/previa`, () => HttpResponse.error()),
    )
    const { usuario } = renderizarApp('/conta/importar')

    await usuario.upload(campoDoArquivo(), extrato())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sem conexão. A importação precisa de internet: confira a conexão e tente de novo.',
    )
  })

  describe('CSV que o servidor não reconhece', () => {
    async function chegarNasColunas() {
      const recebidos = aoReceberPrevia(() =>
        problema(422, 'Não reconhecemos o formato deste CSV.', {
          primeirasLinhas: PRIMEIRAS_LINHAS,
        }),
      )
      const tela = renderizarApp('/conta/importar')
      await tela.usuario.upload(
        campoDoArquivo(),
        extrato('Lançamento;Histórico', 'banco.csv'),
      )
      await screen.findByRole('heading', {
        level: 1,
        name: 'Indicar as colunas',
      })
      return { ...tela, recebidos }
    }

    it('mostra as primeiras linhas e já sugere as colunas', async () => {
      await chegarNasColunas()

      const tabela = screen.getByRole('region', {
        name: 'Primeiras linhas do arquivo',
      })
      expect(within(tabela).getByText('PIX RECEBIDO')).toBeInTheDocument()
      expect(
        within(tabela)
          .getAllByRole('columnheader')
          .map((c) => c.textContent),
      ).toEqual(['A', 'B', 'C', 'D'])
      expect(screen.getByText('Passo 1 de 2')).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Data' })).toHaveDisplayValue(
        'Coluna A (03/11/2026)',
      )
      expect(
        screen.getByRole('combobox', { name: 'Descrição' }),
      ).toHaveDisplayValue('Coluna B (PADARIA)')
      // O saldo também parece valor; o palpite fica com a última coluna numérica.
      expect(
        screen.getByRole('combobox', { name: 'Valor' }),
      ).toHaveDisplayValue('Coluna D (987,50)')
      expect(screen.getByRole('radio', { name: 'Negativo (−)' })).toBeChecked()
    })

    it('manda as colunas escolhidas e o sinal da despesa, e segue para a revisão', async () => {
      const { usuario, recebidos } = await chegarNasColunas()
      recebidos.length = 0
      servidor.use(
        http.post(`${API}/importacoes/previa`, async ({ request }) => {
          recebidos.push(await lerFormulario(request))
          await delay(20)
          return HttpResponse.json(PREVIA)
        }),
      )

      await usuario.selectOptions(
        screen.getByRole('combobox', { name: 'Valor' }),
        'Coluna C (-12,50)',
      )
      await usuario.click(screen.getByRole('radio', { name: 'Positivo (+)' }))
      await usuario.click(
        screen.getByRole('button', { name: 'Continuar para a revisão' }),
      )

      expect(
        screen.getByRole('button', { name: 'Lendo o extrato…' }),
      ).toBeDisabled()
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Revisar lançamentos',
        }),
      ).toBeInTheDocument()
      expect(recebidos).toHaveLength(1)
      const enviado = recebidos[0]
      expect(enviado.get('arquivo')).toEqual({
        texto: 'Lançamento;Histórico',
        arquivo: 'banco.csv',
      })
      expect(enviado.get('colunaData')?.texto).toBe('0')
      expect(enviado.get('colunaDescricao')?.texto).toBe('1')
      expect(enviado.get('colunaValor')?.texto).toBe('2')
      expect(enviado.get('despesaNegativa')?.texto).toBe('false')
    })

    it('pede colunas diferentes para a data, a descrição e o valor', async () => {
      const { usuario, recebidos } = await chegarNasColunas()
      recebidos.length = 0

      await usuario.selectOptions(
        screen.getByRole('combobox', { name: 'Descrição' }),
        'Coluna A (03/11/2026)',
      )
      await usuario.click(
        screen.getByRole('button', { name: 'Continuar para a revisão' }),
      )

      expect(screen.getByRole('alert')).toHaveTextContent(
        'Escolha colunas diferentes para a data, a descrição e o valor.',
      )
      expect(recebidos).toHaveLength(0)
    })

    it('se as colunas não servirem, mostra a mensagem do servidor e fica no passo', async () => {
      const { usuario } = await chegarNasColunas()
      servidor.use(
        http.post(`${API}/importacoes/previa`, () =>
          problema(400, 'A coluna do valor tem algo que não é número.'),
        ),
      )

      await usuario.click(
        screen.getByRole('button', { name: 'Continuar para a revisão' }),
      )

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'A coluna do valor tem algo que não é número.',
      )
      expect(
        screen.getByRole('heading', { level: 1, name: 'Indicar as colunas' }),
      ).toBeInTheDocument()
    })
  })
})

describe('palpite das colunas (#277)', () => {
  it('chama as colunas como a planilha', () => {
    expect([0, 1, 25, 26, 27, 51, 52].map(letraDaColuna)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
    ])
  })

  it('acha a data, o valor e a descrição numa linha comum', () => {
    expect(palpiteDasColunas(['PADARIA', '2026-11-03', 'R$ 12,50'])).toEqual({
      data: 1,
      descricao: 0,
      valor: 2,
    })
  })

  it('sem nada que pareça data ou valor, usa as primeiras colunas que sobram', () => {
    expect(palpiteDasColunas(['a', 'b', 'c'])).toEqual({
      data: 0,
      descricao: 1,
      valor: 2,
    })
    expect(palpiteDasColunas(['sozinha'])).toEqual({
      data: 0,
      descricao: 0,
      valor: 0,
    })
  })
})
