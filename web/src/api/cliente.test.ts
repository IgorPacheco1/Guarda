import { http, HttpResponse } from 'msw/http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { API, servidor } from '../testes/servidor.ts'
import {
  baixarArquivo,
  definirAoAlterarDados,
  definirAoPerderASessao,
  descartarTokenCsrf,
  ErroDaApi,
  nomeDoArquivo,
  requisicao,
} from './cliente.ts'

describe('requisicao', () => {
  it('devolve o corpo da resposta convertido do JSON', async () => {
    servidor.use(
      http.get(`${API}/exemplo`, () => HttpResponse.json({ nome: 'Mercado' })),
    )

    await expect(requisicao('GET', '/exemplo')).resolves.toEqual({
      nome: 'Mercado',
    })
  })

  it('envia o corpo em JSON com o Content-Type certo', async () => {
    servidor.use(
      http.post(`${API}/exemplo`, async ({ request }) =>
        HttpResponse.json({
          tipo: request.headers.get('Content-Type'),
          recebido: await request.json(),
        }),
      ),
    )

    await expect(
      requisicao('POST', '/exemplo', { corpo: { valor: 52.9 } }),
    ).resolves.toEqual({
      tipo: 'application/json',
      recebido: { valor: 52.9 },
    })
  })

  it('monta os parâmetros de consulta e ignora os vazios', async () => {
    servidor.use(
      http.get(`${API}/exemplo`, ({ request }) =>
        HttpResponse.json({ consulta: new URL(request.url).search }),
      ),
    )

    await expect(
      requisicao('GET', '/exemplo', {
        parametros: { de: '2026-11-01', ate: undefined },
      }),
    ).resolves.toEqual({ consulta: '?de=2026-11-01' })
  })

  it('devolve undefined numa resposta 204 sem corpo', async () => {
    servidor.use(
      http.delete(
        `${API}/exemplo`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    )

    await expect(requisicao('DELETE', '/exemplo')).resolves.toBeUndefined()
  })

  it('transforma o ProblemDetail de dados inválidos num ErroDaApi com os erros por campo', async () => {
    servidor.use(
      http.post(`${API}/exemplo`, () =>
        HttpResponse.json(
          {
            title: 'Dados inválidos',
            status: 400,
            detail: 'Um ou mais campos estão inválidos.',
            erros: [
              { campo: 'valor', mensagem: 'O valor deve ser maior que zero.' },
            ],
          },
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    const erro = await requisicao('POST', '/exemplo', { corpo: {} }).catch(
      (e: unknown) => e,
    )

    expect(erro).toBeInstanceOf(ErroDaApi)
    const erroDaApi = erro as ErroDaApi
    expect(erroDaApi.status).toBe(400)
    expect(erroDaApi.titulo).toBe('Dados inválidos')
    expect(erroDaApi.detalhe).toBe('Um ou mais campos estão inválidos.')
    expect(erroDaApi.erroDoCampo('valor')).toBe(
      'O valor deve ser maior que zero.',
    )
    expect(erroDaApi.erroDoCampo('data')).toBeUndefined()
  })

  it('usa a mensagem do ProblemDetail nos erros de negócio (409)', async () => {
    servidor.use(
      http.delete(`${API}/exemplo`, () =>
        HttpResponse.json(
          {
            title: 'Categoria em uso',
            status: 409,
            detail:
              'A categoria tem transações vinculadas e não pode ser excluída.',
          },
          { status: 409 },
        ),
      ),
    )

    await expect(requisicao('DELETE', '/exemplo')).rejects.toMatchObject({
      status: 409,
      titulo: 'Categoria em uso',
      detalhe: 'A categoria tem transações vinculadas e não pode ser excluída.',
      erros: [],
    })
  })

  it('usa uma mensagem padrão quando o erro não vem em JSON', async () => {
    servidor.use(
      http.get(
        `${API}/exemplo`,
        () => new HttpResponse('Bad Gateway', { status: 502 }),
      ),
    )

    await expect(requisicao('GET', '/exemplo')).rejects.toMatchObject({
      status: 502,
      detalhe:
        'O servidor não respondeu como esperado. Tente de novo em instantes.',
    })
  })

  it('avisa quando não consegue falar com o servidor', async () => {
    servidor.use(http.get(`${API}/exemplo`, () => HttpResponse.error()))

    await expect(requisicao('GET', '/exemplo')).rejects.toMatchObject({
      status: 0,
      titulo: 'Sem conexão',
    })
  })
})

describe('CSRF e sessão vencida (#130)', () => {
  beforeEach(() => descartarTokenCsrf())
  afterEach(() => definirAoPerderASessao(undefined))

  it('manda o token CSRF nos pedidos que mudam dados, e não nos de leitura', async () => {
    const cabecalhos: Record<string, string | null> = {}
    servidor.use(
      http.get(`${API}/exemplo`, ({ request }) => {
        cabecalhos.get = request.headers.get('X-XSRF-TOKEN')
        return HttpResponse.json({})
      }),
      http.post(`${API}/exemplo`, ({ request }) => {
        cabecalhos.post = request.headers.get('X-XSRF-TOKEN')
        return HttpResponse.json({})
      }),
    )

    await requisicao('GET', '/exemplo')
    await requisicao('POST', '/exemplo', { corpo: {} })

    expect(cabecalhos).toEqual({ get: null, post: 'token-de-teste' })
  })

  it('busca o token uma vez só e reaproveita', async () => {
    let buscas = 0
    servidor.use(
      http.get(`${API}/auth/csrf`, () => {
        buscas++
        return HttpResponse.json({ token: 't', cabecalho: 'X-XSRF-TOKEN' })
      }),
      http.post(`${API}/exemplo`, () => HttpResponse.json({})),
    )

    await requisicao('POST', '/exemplo', { corpo: {} })
    await requisicao('POST', '/exemplo', { corpo: {} })

    expect(buscas).toBe(1)
  })

  it('num 403 "Sessão desatualizada", busca um token novo e tenta de novo uma vez', async () => {
    const tokens: (string | null)[] = []
    let versao = 0
    servidor.use(
      http.get(`${API}/auth/csrf`, () =>
        HttpResponse.json({ token: `t${++versao}`, cabecalho: 'X-XSRF-TOKEN' }),
      ),
      http.post(`${API}/exemplo`, ({ request }) => {
        const token = request.headers.get('X-XSRF-TOKEN')
        tokens.push(token)
        return token === 't1'
          ? HttpResponse.json(
              {
                title: 'Sessão desatualizada',
                status: 403,
                detail: 'Vencido.',
              },
              {
                status: 403,
                headers: { 'Content-Type': 'application/problem+json' },
              },
            )
          : HttpResponse.json({ ok: true })
      }),
    )

    await expect(
      requisicao('POST', '/exemplo', { corpo: {} }),
    ).resolves.toEqual({
      ok: true,
    })
    expect(tokens).toEqual(['t1', 't2'])
  })

  it('um 401 avisa a sessão, menos nos pedidos de /auth', async () => {
    const aoPerder = vi.fn()
    definirAoPerderASessao(aoPerder)
    const nao = {
      status: 401,
      headers: { 'Content-Type': 'application/problem+json' },
    }
    const corpo = { title: 'Não autenticado', status: 401, detail: 'Entre.' }
    servidor.use(
      http.get(`${API}/exemplo`, () => HttpResponse.json(corpo, nao)),
      http.post(`${API}/auth/entrar`, () => HttpResponse.json(corpo, nao)),
    )

    await expect(
      requisicao('POST', '/auth/entrar', { corpo: {} }),
    ).rejects.toThrow()
    expect(aoPerder).not.toHaveBeenCalled()

    await expect(requisicao('GET', '/exemplo')).rejects.toThrow()
    expect(aoPerder).toHaveBeenCalledOnce()
  })
})

describe('envio de arquivo (#277)', () => {
  beforeEach(() => descartarTokenCsrf())

  it('manda o FormData como está, com o token CSRF e sem o Content-Type de JSON', async () => {
    servidor.use(http.post(`${API}/exemplo`, () => HttpResponse.json({})))
    const espiao = vi.spyOn(globalThis, 'fetch')
    const formulario = new FormData()
    formulario.append('campo', 'valor')

    await requisicao('POST', '/exemplo', { corpo: formulario })

    const opcoes = espiao.mock.calls.at(-1)?.[1]
    espiao.mockRestore()
    expect(opcoes?.body).toBe(formulario)
    // O navegador põe o multipart/form-data com o "boundary"; o app não pode sobrescrever.
    const cabecalhos = new Headers(opcoes?.headers)
    expect(cabecalhos.has('Content-Type')).toBe(false)
    expect(cabecalhos.get('X-XSRF-TOKEN')).toBe('token-de-teste')
  })

  it('guarda as primeiras linhas do CSV não reconhecido (422)', async () => {
    servidor.use(
      http.post(`${API}/exemplo`, () =>
        HttpResponse.json(
          {
            title: 'CSV não reconhecido',
            status: 422,
            detail: 'Não reconhecemos o formato deste CSV.',
            primeirasLinhas: [
              ['Data', 'Valor'],
              ['03/11/2026', '-12,50'],
            ],
          },
          { status: 422 },
        ),
      ),
    )

    await expect(
      requisicao('POST', '/exemplo', { corpo: {} }),
    ).rejects.toMatchObject({
      status: 422,
      primeirasLinhas: [
        ['Data', 'Valor'],
        ['03/11/2026', '-12,50'],
      ],
    })
  })

  it('sem primeiras linhas (ou com algo que não é lista), a lista fica vazia', async () => {
    servidor.use(
      http.post(`${API}/exemplo`, () =>
        HttpResponse.json(
          { title: 'Erro', status: 422, detail: 'x', primeirasLinhas: 'não' },
          { status: 422 },
        ),
      ),
    )

    await expect(
      requisicao('POST', '/exemplo', { corpo: {} }),
    ).rejects.toMatchObject({ primeirasLinhas: [] })
  })
})

describe('baixarArquivo (#269)', () => {
  afterEach(() => definirAoPerderASessao(undefined))

  it('devolve o conteúdo e o nome do Content-Disposition', async () => {
    servidor.use(
      http.get(
        `${API}/arquivo`,
        () =>
          new HttpResponse('conteúdo', {
            headers: {
              'Content-Type': 'application/zip',
              'Content-Disposition': 'attachment; filename="dados.zip"',
            },
          }),
      ),
    )

    const arquivo = await baixarArquivo('/arquivo', { mes: '2026-11' })

    expect(arquivo.nome).toBe('dados.zip')
    expect(await arquivo.conteudo.text()).toBe('conteúdo')
  })

  it('sem Content-Disposition, o nome fica indefinido', async () => {
    servidor.use(http.get(`${API}/arquivo`, () => new HttpResponse('x')))

    expect((await baixarArquivo('/arquivo')).nome).toBeUndefined()
  })

  it('erros viram ErroDaApi, e o 401 avisa a sessão', async () => {
    const aoPerder = vi.fn()
    definirAoPerderASessao(aoPerder)
    servidor.use(
      http.get(`${API}/arquivo`, () =>
        HttpResponse.json(
          { title: 'Não autenticado', status: 401, detail: 'Entre.' },
          {
            status: 401,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
      http.get(
        `${API}/quebrado`,
        () => new HttpResponse('ops', { status: 500 }),
      ),
    )

    await expect(baixarArquivo('/arquivo')).rejects.toMatchObject({
      status: 401,
      detalhe: 'Entre.',
    })
    expect(aoPerder).toHaveBeenCalledOnce()

    await expect(baixarArquivo('/quebrado')).rejects.toMatchObject({
      status: 500,
    })
    expect(aoPerder).toHaveBeenCalledOnce()
  })

  it('sem resposta do servidor, é erro de conexão (status 0)', async () => {
    servidor.use(http.get(`${API}/arquivo`, () => HttpResponse.error()))

    await expect(baixarArquivo('/arquivo')).rejects.toMatchObject({
      status: 0,
    })
  })
})

describe('nomeDoArquivo (#269)', () => {
  it('lê o nome com e sem aspas', () => {
    expect(nomeDoArquivo('attachment; filename="a b.zip"')).toBe('a b.zip')
    expect(nomeDoArquivo('attachment; filename=dados.pdf')).toBe('dados.pdf')
  })

  it('sem nome, devolve undefined', () => {
    expect(nomeDoArquivo(null)).toBeUndefined()
    expect(nomeDoArquivo('attachment')).toBeUndefined()
  })
})

describe('depois de mudar dados (#335)', () => {
  beforeEach(() => descartarTokenCsrf())
  afterEach(() => definirAoAlterarDados(undefined))

  it('avisa depois de um pedido que mudou dados e deu certo', async () => {
    servidor.use(http.post(`${API}/exemplo`, () => HttpResponse.json({})))
    let avisos = 0
    definirAoAlterarDados(() => (avisos += 1))

    await requisicao('POST', '/exemplo', { corpo: {} })

    expect(avisos).toBe(1)
  })

  it('não avisa em leituras, em pedidos que falharam nem em /auth', async () => {
    servidor.use(
      http.get(`${API}/exemplo`, () => HttpResponse.json({})),
      http.post(`${API}/exemplo`, () =>
        HttpResponse.json(
          { title: 'Dados inválidos', status: 400, detail: 'Não.' },
          { status: 400 },
        ),
      ),
      http.post(
        `${API}/auth/sair`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    )
    let avisos = 0
    definirAoAlterarDados(() => (avisos += 1))

    await requisicao('GET', '/exemplo')
    await expect(
      requisicao('POST', '/exemplo', { corpo: {} }),
    ).rejects.toBeInstanceOf(ErroDaApi)
    await requisicao('POST', '/auth/sair')

    expect(avisos).toBe(0)
  })
})
