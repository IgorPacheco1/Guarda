import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MovimentoDaMeta } from '../api/tipos.ts'
import { meta, respostasPadrao } from '../testes/dados.ts'
import { esperarFoco } from '../testes/foco.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

const ID = meta().id
const ENDERECO = `/planejar/metas/${ID}`

/** Uma API de mentira com uma meta de R$ 3.000,00 que guarda os movimentos, sem repetir o mesmo id. */
function comMeta({
  guardado = 1200,
  prazo = null as string | null,
  arquivada = false,
} = {}) {
  let movimentos: MovimentoDaMeta[] =
    guardado > 0
      ? [{ id: '0', tipo: 'GUARDAR', valor: guardado, data: '2027-01-05' }]
      : []
  const enviados: MovimentoDaMeta[] = []
  const total = () =>
    movimentos.reduce(
      (soma, m) => soma + (m.tipo === 'GUARDAR' ? m.valor : -m.valor),
      0,
    )
  const atual = () => meta({ prazo, arquivada, guardado: total() })
  servidor.use(
    http.get(`${API}/metas/:id`, () => HttpResponse.json(atual())),
    http.get(`${API}/metas/:id/movimentos`, () =>
      HttpResponse.json([...movimentos].reverse()),
    ),
    http.post(`${API}/metas/:id/movimentos`, async ({ request }) => {
      const novo = (await request.json()) as MovimentoDaMeta
      enviados.push(novo)
      if (!movimentos.some((m) => m.id === novo.id)) {
        movimentos = [...movimentos, novo]
      }
      return HttpResponse.json(atual())
    }),
    http.delete(`${API}/metas/:id/movimentos/:movimentoId`, ({ params }) => {
      movimentos = movimentos.filter((m) => m.id !== params.movimentoId)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return enviados
}

const progresso = () => screen.getByRole('region', { name: 'Progresso' })
const aviso = async (texto: RegExp) => {
  const encontrado = await screen.findByText(texto)
  return within(encontrado.closest<HTMLElement>('[role=status]')!)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 20, 14, 0)) // 20/01/2027
  servidor.use(...respostasPadrao())
})

afterEach(() => {
  vi.useRealTimers()
})

describe('guardar e retirar (#445)', () => {
  it('com prazo, guarda o valor do mês num toque e dá para desfazer', async () => {
    const enviados = comMeta({ prazo: '2027-06' })
    const { usuario } = renderizarApp(ENDERECO)

    await usuario.click(
      await screen.findByRole('button', { name: /^Guardar R\$\s300,00$/ }),
    )
    const noAviso = await aviso(/^Você guardou R\$\s300,00\.$/)
    expect(progresso()).toHaveTextContent(/R\$\s1\.500,00/)
    expect(progresso()).toHaveTextContent(
      /Guarde R\$\s250,00 por mês até junho/,
    )
    expect(enviados).toMatchObject([
      { tipo: 'GUARDAR', valor: 300, data: '2027-01-20' },
    ])
    const movimentos = screen.getByRole('region', { name: 'Movimentos' })
    await waitFor(() =>
      expect(within(movimentos).getAllByRole('listitem')).toHaveLength(2),
    )

    await usuario.click(noAviso.getByRole('button', { name: 'Desfazer' }))
    expect(await screen.findByText('Desfeito.')).toBeVisible()
    expect(progresso()).toHaveTextContent(/R\$\s1\.200,00/)
    await waitFor(() =>
      expect(within(movimentos).getAllByRole('listitem')).toHaveLength(1),
    )
  })

  it('guarda outro valor, em outro dia, pela folha', async () => {
    const enviados = comMeta()
    const { usuario } = renderizarApp(ENDERECO)

    await usuario.click(await screen.findByRole('button', { name: 'Guardar' }))
    const folha = await screen.findByRole('dialog', {
      name: 'Guardar em Viagem',
    })
    expect(folha).toHaveTextContent('O Guardá só anota')
    await usuario.type(within(folha).getByLabelText('Quanto guardou'), '5000')
    await usuario.click(within(folha).getByRole('button', { name: 'Ontem' }))
    await usuario.click(within(folha).getByRole('button', { name: 'Guardar' }))

    await aviso(/^Você guardou R\$\s50,00\.$/)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(enviados).toMatchObject([{ valor: 50, data: '2027-01-19' }])
    await esperarFoco(screen.getByRole('button', { name: 'Guardar' }))
  })

  it('retira, mas não mais do que está guardado', async () => {
    const enviados = comMeta()
    const { usuario } = renderizarApp(ENDERECO)

    await usuario.click(await screen.findByRole('button', { name: 'Retirar' }))
    const folha = await screen.findByRole('dialog', {
      name: 'Retirar de Viagem',
    })
    const valor = within(folha).getByLabelText('Quanto retirou')
    expect(valor).toHaveAccessibleDescription(/Guardado: R\$\s1\.200,00/)
    await usuario.click(within(folha).getByRole('button', { name: 'Retirar' }))
    expect(valor).toHaveAccessibleDescription(
      /Informe um valor maior que zero\./,
    )

    await usuario.type(valor, '120001')
    await usuario.click(within(folha).getByRole('button', { name: 'Retirar' }))
    expect(valor).toHaveAccessibleDescription(
      /Só dá para retirar o que está guardado/,
    )
    expect(enviados).toEqual([])

    await usuario.type(valor, '{Backspace}')
    await usuario.click(within(folha).getByRole('button', { name: 'Retirar' }))
    await aviso(/^Você retirou R\$\s120,00\.$/)
    expect(progresso()).toHaveTextContent(/R\$\s1\.080,00/)
  })

  it('sem nada guardado, não oferece retirar; arquivada, nem guardar', async () => {
    comMeta({ guardado: 0 })
    renderizarApp(ENDERECO)
    expect(await screen.findByRole('button', { name: 'Guardar' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Retirar' })).toBeNull()
    cleanup()

    comMeta({ arquivada: true })
    renderizarApp(ENDERECO)
    await screen.findByText('Arquivada')
    expect(screen.queryByRole('button', { name: /^Guardar/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retirar' })).toBeNull()
  })

  it('ao chegar no valor, comemora no lugar do aviso, e desfazer volta atrás', async () => {
    comMeta({ prazo: '2027-01' })
    const { usuario } = renderizarApp(ENDERECO)

    await usuario.click(
      await screen.findByRole('button', { name: /^Guardar R\$\s1\.800,00$/ }),
    )
    const titulo = await screen.findByRole('heading', {
      name: 'Meta alcançada!',
    })
    await esperarFoco(titulo)
    const festa = screen.getByRole('region', { name: 'Meta alcançada!' })
    expect(festa).toHaveTextContent(/Você juntou R\$\s3\.000,00 para Viagem\./)
    expect(screen.queryByText(/^Você guardou/)).toBeNull()

    await usuario.click(within(festa).getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(titulo).not.toBeInTheDocument())
    expect(progresso()).toHaveTextContent(/R\$\s1\.200,00/)
  })

  it('quem já tinha chegado não vê a comemoração de novo', async () => {
    comMeta({ guardado: 3000 })
    const { usuario } = renderizarApp(ENDERECO)

    await usuario.click(await screen.findByRole('button', { name: 'Guardar' }))
    await usuario.type(await screen.findByLabelText('Quanto guardou'), '1000')
    await usuario.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Guardar',
      }),
    )
    await aviso(/^Você guardou/)
    expect(screen.queryByText('Meta alcançada!')).toBeNull()
  })

  it('se a resposta se perder, tentar de novo não guarda duas vezes', async () => {
    const enviados = comMeta({ prazo: '2027-06' })
    const perdidos: MovimentoDaMeta[] = []
    servidor.use(
      http.post(
        `${API}/metas/:id/movimentos`,
        async ({ request }) => {
          perdidos.push((await request.json()) as MovimentoDaMeta)
          return HttpResponse.error()
        },
        { once: true },
      ),
    )
    const { usuario } = renderizarApp(ENDERECO)
    const guardar = await screen.findByRole('button', {
      name: /^Guardar R\$\s300,00$/,
    })

    await usuario.click(guardar)
    expect(await screen.findByText(/^Sem conexão/)).toBeVisible()
    await usuario.click(guardar)
    await aviso(/^Você guardou/)
    expect(enviados).toEqual(perdidos)
  })

  it('com os valores escondidos, o botão e o aviso não mostram quanto', async () => {
    comMeta({ prazo: '2027-06' })
    const { usuario } = renderizarApp(ENDERECO)
    await usuario.click(
      await screen.findByRole('button', { name: 'Esconder valores' }),
    )

    const guardar = screen.getByRole('button', { name: /^Guardar/ })
    expect(guardar).not.toHaveTextContent('300')
    await usuario.click(guardar)
    expect(await screen.findByText('Você guardou dinheiro.')).toBeVisible()
  })

  it('se não der para desfazer, explica por quê', async () => {
    comMeta({ prazo: '2027-06' })
    const detail = 'Não dá para desfazer: uma parte já foi retirada.'
    servidor.use(
      http.delete(`${API}/metas/:id/movimentos/:movimentoId`, () =>
        HttpResponse.json(
          { title: 'Dinheiro já retirado', status: 409, detail },
          { status: 409 },
        ),
      ),
    )
    const { usuario } = renderizarApp(ENDERECO)
    await usuario.click(
      await screen.findByRole('button', { name: /^Guardar R/ }),
    )
    await usuario.click(
      (await aviso(/^Você guardou/)).getByRole('button', { name: 'Desfazer' }),
    )
    expect(await screen.findByText(detail)).toBeVisible()
    expect(progresso()).toHaveTextContent(/R\$\s1\.500,00/)
  })
})

describe('o guardado no Mês (#445)', () => {
  const comGuardado = (guardado: number, temMetas = true) => {
    const periodos: string[] = []
    servidor.use(
      http.get(`${API}/metas/guardado`, ({ request }) => {
        periodos.push(new URL(request.url).search)
        return HttpResponse.json({ de: '', ate: '', guardado, temMetas })
      }),
    )
    return periodos
  }

  it('aparece fora do saldo e leva para Planejar', async () => {
    const periodos = comGuardado(300)
    renderizarApp('/mes')

    const link = await screen.findByRole('link', {
      name: /^Guardado nas metas Não conta como gasto R\$\s300,00$/,
    })
    expect(link).toHaveAttribute('href', '/planejar?m=2027-01')
    expect(periodos[0]).toBe('?de=2027-01-01&ate=2027-01-31')
  })

  it('se retirou mais do que guardou, diz quanto saiu', async () => {
    comGuardado(-100)
    renderizarApp('/mes')
    expect(
      await screen.findByRole('link', {
        name: /^Retirado das metas Não conta como receita R\$\s100,00$/,
      }),
    ).toBeVisible()
  })

  it('não aparece para quem não tem meta', async () => {
    const periodos = comGuardado(0, false)
    renderizarApp('/mes')
    await waitFor(() => expect(periodos).not.toHaveLength(0))
    expect(screen.queryByText(/das metas|nas metas/)).toBeNull()
  })

  it('nem pergunta num mês que ainda não chegou', async () => {
    const periodos = comGuardado(0)
    renderizarApp('/mes?m=2027-02')
    await screen.findByText(/^Nenhum lançamento em/)
    expect(periodos).toEqual([])
  })
})
