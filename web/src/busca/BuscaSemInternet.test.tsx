import { act, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw/http'
import { beforeEach, describe, expect, it } from 'vitest'
import { guardarCopia } from '../offline/copia.ts'
import {
  COPIA_VAZIA,
  pagina,
  respostasPadrao,
  SALARIO,
  transacao,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

/** A API sem resposta, como em modo avião (também a sessão, a cópia e as categorias). */
function semInternet() {
  servidor.use(
    http.get(`${API}/eu`, () => HttpResponse.error()),
    http.get(`${API}/eu/copia-offline`, () => HttpResponse.error()),
    http.get(`${API}/transacoes`, () => HttpResponse.error()),
    http.get(`${API}/categorias`, () => HttpResponse.error()),
  )
}

const DO_BAIRRO = transacao({
  id: 'bairro',
  data: '2026-02-02',
  valor: 64.9,
  descricao: 'Mercado do bairro',
})
const BOM_PRECO = transacao({
  id: 'bom-preco',
  data: '2026-12-08',
  valor: 212.4,
  descricao: 'Mercado Bom Preço',
})
const SALARIO_DE_DEZEMBRO = transacao({
  id: 'salario',
  data: '2026-12-05',
  valor: 4800,
  descricao: 'Salário de dezembro',
  categoria: {
    id: SALARIO.id,
    nome: SALARIO.nome,
    tipo: SALARIO.tipo,
    icone: SALARIO.icone,
    cor: SALARIO.cor,
  },
})

describe('Busca sem internet (#338, ADR-0041)', () => {
  beforeEach(async () => {
    servidor.use(...respostasPadrao())
    await guardarCopia({
      ...COPIA_VAZIA,
      transacoes: [DO_BAIRRO, SALARIO_DE_DEZEMBRO, BOM_PRECO],
    })
  })

  it('busca nos lançamentos guardados, do mais recente ao mais antigo, e avisa o período', async () => {
    semInternet()

    renderizarApp('/buscar?descricao=mercado')

    expect(await screen.findByText('Mercado Bom Preço')).toBeInTheDocument()
    expect(screen.getByText('Mercado do bairro')).toBeInTheDocument()
    expect(screen.queryByText('Salário de dezembro')).toBeNull()
    const [maisRecente, maisAntigo] = screen.getAllByText(/^Mercado /)
    expect(maisRecente).toHaveTextContent('Bom Preço')
    expect(maisAntigo).toHaveTextContent('do bairro')
    expect(screen.getByText(/Sem internet · dados de/)).toBeInTheDocument()
    expect(
      screen.getByText(
        'Sem internet, a busca olha só os lançamentos guardados neste aparelho: janeiro a dezembro de 2026.',
      ),
    ).toBeInTheDocument()
  })

  it('aplica os filtros do endereço na cópia', async () => {
    semInternet()

    renderizarApp('/buscar?tipo=RECEITA')

    expect(await screen.findByText('Salário de dezembro')).toBeInTheDocument()
    expect(screen.queryByText('Mercado Bom Preço')).toBeNull()
  })

  it('um período que passa da cópia busca só na parte guardada', async () => {
    semInternet()

    renderizarApp('/buscar?de=2025-01-01&ate=2026-03-31')

    expect(await screen.findByText('Mercado do bairro')).toBeInTheDocument()
    expect(screen.queryByText('Mercado Bom Preço')).toBeNull()
  })

  it('quando a conexão volta, busca na API e o aviso some', async () => {
    semInternet()
    renderizarApp('/buscar?descricao=mercado')
    await screen.findByText('Mercado Bom Preço')

    servidor.use(
      http.get(`${API}/transacoes`, () =>
        HttpResponse.json(pagina([transacao({ descricao: 'Mercado da API' })])),
      ),
    )
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    expect(await screen.findByText('Mercado da API')).toBeInTheDocument()
    expect(
      screen.queryByText(/a busca olha só os lançamentos guardados/),
    ).toBeNull()
  })
})

describe('Busca sem internet e sem cópia (#338)', () => {
  it('continua como antes: mostra o erro, sem aviso de cópia', async () => {
    servidor.use(...respostasPadrao())
    semInternet()

    renderizarApp('/buscar?descricao=mercado')

    expect(
      await screen.findByText(
        'Não foi possível falar com o servidor. Confira sua conexão e tente de novo.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Sem internet · dados de/)).toBeNull()
  })
})
