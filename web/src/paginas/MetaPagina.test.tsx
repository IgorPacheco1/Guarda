import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Meta, MetaEnviada, MovimentoDaMeta } from '../api/tipos.ts'
import { montarMeta } from '../metas/situacao.ts'
import { meta, respostasPadrao } from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const HOJE = '2027-01'

/** Uma API de mentira que guarda as metas e anota o que recebeu. */
function comMetas(iniciais: Meta[] = [], movimentos: MovimentoDaMeta[] = []) {
  let metas = [...iniciais]
  const pedidos: unknown[] = []
  const achar = (id: unknown) => metas.find((m) => m.id === id)
  const naoEncontrada = () =>
    HttpResponse.json(
      { title: 'Meta não encontrada', status: 404, detail: 'Não existe.' },
      { status: 404 },
    )
  const gravar = (nova: Meta) => {
    metas = [...metas.filter((m) => m.id !== nova.id), nova]
    return HttpResponse.json(nova)
  }
  const montar = (dados: MetaEnviada, atual?: Meta) =>
    montarMeta(
      {
        id: atual?.id ?? 'criada',
        nome: dados.nome,
        valor: dados.valor,
        icone: dados.icone ?? 'piggy-bank',
        cor: dados.cor ?? 'azul',
        prazo: dados.prazo ?? null,
        arquivada: atual?.arquivada ?? false,
      },
      atual?.guardado ?? 0,
      HOJE,
    )
  servidor.use(
    http.get(`${API}/metas`, () => HttpResponse.json(metas)),
    http.post(`${API}/metas`, async ({ request }) => {
      const dados = (await request.json()) as MetaEnviada
      pedidos.push(dados)
      return gravar(montar(dados))
    }),
    http.get(`${API}/metas/:id`, ({ params }) => {
      const encontrada = achar(params.id)
      return encontrada ? HttpResponse.json(encontrada) : naoEncontrada()
    }),
    http.put(`${API}/metas/:id`, async ({ request, params }) => {
      const dados = (await request.json()) as MetaEnviada
      pedidos.push(dados)
      return gravar(montar(dados, achar(params.id)))
    }),
    http.put(`${API}/metas/:id/arquivada`, async ({ request, params }) => {
      const dados = (await request.json()) as { arquivada: boolean }
      pedidos.push(dados)
      return gravar({ ...achar(params.id)!, ...dados })
    }),
    http.delete(`${API}/metas/:id`, ({ params }) => {
      pedidos.push('excluiu')
      metas = metas.filter((m) => m.id !== params.id)
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${API}/metas/:id/movimentos`, () =>
      HttpResponse.json(movimentos),
    ),
  )
  return pedidos
}

const VIAGEM = meta({ prazo: '2027-07' })
const ENDERECO = `/planejar/metas/${VIAGEM.id}`
const dasMetas = () => screen.findByRole('region', { name: 'Metas' })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 20, 14, 0)) // 20/01/2027
  servidor.use(...respostasPadrao())
})

afterEach(() => {
  vi.useRealTimers()
})

describe('As metas em Planejar (#444)', () => {
  it('mostra quanto já foi guardado, o ritmo e a porcentagem', async () => {
    comMetas([
      VIAGEM,
      meta({ id: 'b', nome: 'Reserva', guardado: 0 }),
      meta({ id: 'c', nome: 'Celular', guardado: 3000 }),
      meta({ id: 'd', nome: 'Curso', prazo: '2026-12' }),
    ])
    renderizarApp('/planejar')

    const metas = await dasMetas()
    const viagem = await within(metas).findByRole('link', { name: /^Viagem/ })
    expect(viagem).toHaveTextContent(/R\$\s1\.200,00 de R\$\s3\.000,00/)
    expect(viagem).toHaveTextContent(/Guarde R\$\s257,15 por mês até julho/)
    expect(viagem).toHaveTextContent('40%')
    expect(viagem).toHaveAttribute('href', ENDERECO)
    expect(
      within(metas).getByRole('link', { name: /^Reserva.*Sem prazo.*0%/ }),
    ).toBeVisible()
    expect(
      within(metas).getByRole('link', { name: /^Celular.*Você chegou lá!/ }),
    ).toBeVisible()
    expect(
      within(metas).getByRole('link', {
        name: /^Curso.*O prazo era dezembro de 2026/,
      }),
    ).toBeVisible()
  })

  it('sem metas, convida a criar a primeira', async () => {
    renderizarApp('/planejar')

    const metas = await dasMetas()
    expect(
      await within(metas).findByRole('link', { name: 'Criar uma meta' }),
    ).toHaveAttribute('href', '/planejar/metas/nova')
    expect(within(metas).queryByRole('link', { name: 'Nova meta' })).toBeNull()
  })

  it('recolhe as arquivadas no fim', async () => {
    comMetas([meta({ nome: 'Antiga', arquivada: true })])
    const { usuario } = renderizarApp('/planejar')

    const resumo = await screen.findByText('Arquivadas (1)')
    expect(screen.getByText('Antiga')).not.toBeVisible()
    await usuario.click(resumo)
    expect(screen.getByText('Antiga')).toBeVisible()
  })

  it('o olho esconde os valores, e a meta aberta continua com eles escondidos', async () => {
    comMetas([VIAGEM])
    const { usuario } = renderizarApp('/planejar')
    await screen.findByRole('link', { name: /^Viagem/ })

    await usuario.click(
      await screen.findByRole('button', { name: 'Esconder valores' }),
    )
    const viagem = screen.getByRole('link', { name: /^Viagem/ })
    expect(viagem).not.toHaveTextContent('1.200,00')
    expect(viagem).not.toHaveTextContent('257,15')

    await usuario.click(viagem)
    const progresso = await screen.findByRole('region', { name: 'Progresso' })
    expect(progresso).not.toHaveTextContent('1.200,00')
    expect(
      within(progresso).getByRole('button', { name: 'Esconder valores' }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('se não carregar, avisa e tenta de novo, sem atrapalhar o orçamento', async () => {
    let falhar = true
    servidor.use(
      http.get(`${API}/metas`, () =>
        falhar ? HttpResponse.error() : HttpResponse.json([VIAGEM]),
      ),
    )
    const { usuario } = renderizarApp('/planejar')

    const metas = await dasMetas()
    expect(await within(metas).findByRole('alert')).toBeVisible()
    expect(screen.getByRole('region', { name: 'Orçamento' })).toBeVisible()
    falhar = false
    await usuario.click(
      within(metas).getByRole('button', { name: 'Tentar de novo' }),
    )
    expect(
      await within(metas).findByRole('link', { name: /^Viagem/ }),
    ).toBeVisible()
  })
})

describe('A tela da meta (#444)', () => {
  it('mostra o progresso, o ritmo e os movimentos', async () => {
    comMetas(
      [VIAGEM],
      [
        { id: '2', tipo: 'RETIRAR', valor: 100, data: '2027-01-10' },
        { id: '1', tipo: 'GUARDAR', valor: 1300, data: '2027-01-05' },
      ],
    )
    renderizarApp(ENDERECO)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Viagem' }),
    ).toBeVisible()
    const progresso = screen.getByRole('region', { name: 'Progresso' })
    expect(progresso).toHaveTextContent(/Guardado.*R\$\s1\.200,00/)
    expect(progresso).toHaveTextContent(/de R\$\s3\.000,00/)
    expect(progresso).toHaveTextContent('40%')
    expect(progresso).toHaveTextContent(/Faltam R\$\s1\.800,00/)
    expect(progresso).toHaveTextContent(/Guarde R\$\s257,15 por mês até julho/)

    const [retirou, guardou] = await within(
      screen.getByRole('region', { name: 'Movimentos' }),
    ).findAllByRole('listitem')
    expect(retirou).toHaveTextContent(/^Retirou.*− R\$\s100,00$/)
    expect(guardou).toHaveTextContent(/^Guardou.*\+ R\$\s1\.300,00$/)
    expect(screen.getByText(/O Guardá só anota/)).toBeVisible()
  })

  it('alcançada, não diz que falta; sem movimentos, avisa', async () => {
    comMetas([meta({ guardado: 3000 })])
    renderizarApp(ENDERECO)

    const progresso = await screen.findByRole('region', { name: 'Progresso' })
    expect(progresso).toHaveTextContent('Você chegou lá!')
    expect(progresso).not.toHaveTextContent('Faltam')
    expect(
      await screen.findByText('Você ainda não guardou nada nesta meta.'),
    ).toBeVisible()
  })

  it('a que não existe leva de volta para Planejar', async () => {
    comMetas()
    renderizarApp('/planejar/metas/outra')

    expect(await screen.findByText(/^Meta não encontrada/)).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Ir para Planejar' }),
    ).toHaveAttribute('href', '/planejar')
  })
})

describe('Criar e editar uma meta (#444)', () => {
  it('cria só com o nome e o valor', async () => {
    const pedidos = comMetas()
    const { usuario } = renderizarApp('/planejar/metas/nova')

    await usuario.type(await screen.findByLabelText('Nome'), ' Viagem ')
    await usuario.type(screen.getByLabelText('Quanto quer juntar'), '300000')
    await usuario.click(screen.getByRole('button', { name: 'Criar meta' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Viagem' }),
    ).toBeVisible()
    expect(screen.getByText('Meta criada.')).toBeVisible()
    expect(pedidos).toEqual([
      { nome: 'Viagem', valor: 3000, icone: 'piggy-bank', cor: 'azul' },
    ])
  })

  it('diz na hora quanto guardar por mês', async () => {
    const pedidos = comMetas()
    const { usuario } = renderizarApp('/planejar/metas/nova')
    await usuario.type(await screen.findByLabelText('Nome'), 'Viagem')
    await usuario.type(screen.getByLabelText('Quanto quer juntar'), '300000')
    expect(screen.queryByText(/^Guarde/)).toBeNull()

    await usuario.click(screen.getByRole('button', { name: '6 meses' }))
    expect(
      screen.getByText(/^Guarde R\$\s500,00 por mês até junho$/),
    ).toBeVisible()

    await usuario.click(screen.getByRole('button', { name: 'Outro mês' }))
    await usuario.selectOptions(screen.getByLabelText('Mês do prazo'), 'Julho')
    await usuario.selectOptions(screen.getByLabelText('Ano do prazo'), '2028')
    expect(
      screen.getByText(/^Guarde R\$\s157,90 por mês até julho de 2028$/),
    ).toBeVisible()

    await usuario.click(screen.getByRole('button', { name: 'Avião' }))
    await usuario.click(screen.getByRole('button', { name: 'Verde' }))
    await usuario.click(screen.getByRole('button', { name: 'Criar meta' }))
    await waitFor(() =>
      expect(pedidos).toEqual([
        {
          nome: 'Viagem',
          valor: 3000,
          icone: 'plane',
          cor: 'verde',
          prazo: '2028-07',
        },
      ]),
    )
  })

  it('confere os campos antes de enviar', async () => {
    const pedidos = comMetas()
    const { usuario } = renderizarApp('/planejar/metas/nova')

    await usuario.click(
      await screen.findByRole('button', { name: 'Outro mês' }),
    )
    await usuario.click(screen.getByRole('button', { name: 'Criar meta' }))
    await esperarFoco(screen.getByLabelText('Nome'))
    expect(screen.getByLabelText('Nome')).toHaveAccessibleDescription(
      'O nome é obrigatório.',
    )
    expect(
      screen.getByLabelText('Quanto quer juntar'),
    ).toHaveAccessibleDescription('Informe quanto quer juntar.')
    expect(screen.getByLabelText('Mês do prazo')).toHaveAccessibleDescription(
      'Escolha o mês e o ano.',
    )
    expect(pedidos).toEqual([])
  })

  it('editar desconta o que já foi guardado e aceita o prazo que já venceu', async () => {
    const pedidos = comMetas([meta({ prazo: '2026-12' })])
    const { usuario } = renderizarApp(`${ENDERECO}/editar`)

    const nome = await screen.findByLabelText('Nome')
    expect(nome).toHaveValue('Viagem')
    expect(screen.getByLabelText('Ano do prazo')).toHaveValue('2026')
    await usuario.clear(nome)
    await usuario.type(nome, 'Praia')
    await usuario.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    )
    expect(await screen.findByText('Meta salva.')).toBeVisible()
    expect(pedidos).toMatchObject([{ nome: 'Praia', prazo: '2026-12' }])

    await usuario.click(
      await screen.findByRole('link', { name: 'Editar a meta' }),
    )
    await usuario.click(await screen.findByRole('button', { name: '6 meses' }))
    expect(
      screen.getByText(/^Guarde R\$\s300,00 por mês até junho$/),
    ).toBeVisible()
  })

  it('não troca para um prazo que já passou', async () => {
    const pedidos = comMetas([meta({ prazo: '2026-12' })])
    const { usuario } = renderizarApp(`${ENDERECO}/editar`)

    await usuario.selectOptions(
      await screen.findByLabelText('Mês do prazo'),
      'Novembro',
    )
    await usuario.click(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    )
    expect(
      screen.getByText('O prazo deve ser este mês ou um depois dele.'),
    ).toBeVisible()
    expect(pedidos).toEqual([])
  })

  it('arquiva e traz de volta', async () => {
    const pedidos = comMetas([VIAGEM])
    const { usuario } = renderizarApp(`${ENDERECO}/editar`)

    await usuario.click(
      await screen.findByRole('button', { name: 'Arquivar meta' }),
    )
    expect(await screen.findByText('Meta arquivada.')).toBeVisible()
    await usuario.click(await screen.findByText('Arquivadas (1)'))
    await usuario.click(screen.getByRole('link', { name: /^Viagem/ }))
    expect(await screen.findByText('Arquivada')).toBeVisible()

    await usuario.click(
      await screen.findByRole('link', { name: 'Editar a meta' }),
    )
    await usuario.click(
      await screen.findByRole('button', { name: 'Trazer de volta' }),
    )
    expect(await screen.findByText('Meta de volta.')).toBeVisible()
    expect(pedidos).toEqual([{ arquivada: true }, { arquivada: false }])
  })

  it('excluir pergunta antes, com o foco em Cancelar', async () => {
    const pedidos = comMetas([VIAGEM])
    const { usuario } = renderizarApp(`${ENDERECO}/editar`)

    await usuario.click(
      await screen.findByRole('button', { name: 'Excluir meta' }),
    )
    expect(screen.getByText(/^Excluir esta meta\?/)).toBeVisible()
    await esperarFoco(screen.getByRole('button', { name: 'Cancelar' }))
    expect(pedidos).toEqual([])

    await usuario.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(await screen.findByText('Meta excluída.')).toBeVisible()
    expect(
      await screen.findByRole('link', { name: 'Criar uma meta' }),
    ).toBeVisible()
  })

  it('sem internet, avisa e não perde o que foi preenchido', async () => {
    servidor.use(http.post(`${API}/metas`, () => HttpResponse.error()))
    const { usuario } = renderizarApp('/planejar/metas/nova')
    await usuario.type(await screen.findByLabelText('Nome'), 'Viagem')
    await usuario.type(screen.getByLabelText('Quanto quer juntar'), '300000')
    await usuario.click(screen.getByRole('button', { name: 'Criar meta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/^Sem conexão/)
    expect(screen.getByLabelText('Nome')).toHaveValue('Viagem')
    expect(screen.getByRole('button', { name: 'Criar meta' })).toBeEnabled()
  })
})
