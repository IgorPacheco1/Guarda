import { screen, waitFor } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import {
  guardarNaFila,
  lerFila,
  lerUsuarioDoAparelho,
  prepararParaOUsuario,
} from '../fila/banco.ts'
import { guardarCopia, lerInfo } from '../offline/copia.ts'
import { salvarVerSemInternet } from '../preferencias/verSemInternet.ts'
import {
  COPIA_VAZIA,
  MERCADO,
  respostasPadrao,
  USUARIO,
} from '../testes/dados.ts'
import { renderizarApp } from '../testes/renderizar.tsx'
import { API, servidor } from '../testes/servidor.ts'

function problema(
  status: number,
  titulo: string,
  detalhe: string,
  erros: object[] = [],
) {
  return HttpResponse.json(
    { title: titulo, status, detail: detalhe, erros },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

const CARREGANDO = { situacao: 'carregando' } as const
const ANONIMO = { situacao: 'anonimo' } as const

describe('sessão no app (#130)', () => {
  /** Quem abre o app sem sessão: o servidor responde 401 e as telas de depois de entrar existem. */
  function semSessao() {
    servidor.use(
      ...respostasPadrao(),
      http.get(`${API}/eu`, () => problema(401, 'Não autenticado', 'Entre.')),
    )
  }

  it('sem sessão (401 ao abrir), leva para a tela de entrar', async () => {
    servidor.use(
      ...respostasPadrao(),
      http.get(`${API}/eu`, () => problema(401, 'Não autenticado', 'Entre.')),
    )

    const { roteador } = renderizarApp('/mes', CARREGANDO)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Entrar' }),
    ).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/entrar')
  })

  it('com sessão, abre a tela pedida', async () => {
    servidor.use(...respostasPadrao())

    renderizarApp('/mes', CARREGANDO)

    expect(
      await screen.findByRole('button', { name: 'Mês anterior' }),
    ).toBeInTheDocument()
  })

  it('sem conexão ao abrir, usa o último usuário do aparelho', async () => {
    await prepararParaOUsuario(USUARIO)
    servidor.use(
      ...respostasPadrao(),
      http.get(`${API}/eu`, () => HttpResponse.error()),
    )

    renderizarApp('/', CARREGANDO)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Lançar' }),
    ).toBeInTheDocument()
  })

  it('sem conexão, quem já está logado continua logado', async () => {
    servidor.use(
      ...respostasPadrao(),
      http.get(`${API}/eu`, () => HttpResponse.error()),
    )

    renderizarApp('/mes')

    expect(
      await screen.findByRole('button', { name: 'Mês anterior' }),
    ).toBeInTheDocument()
    // A conferência ao abrir falhou por falta de conexão: a sessão não cai por isso.
    await new Promise((resolver) => setTimeout(resolver, 50))
    expect(screen.queryByRole('heading', { name: 'Entrar' })).toBeNull()
  })

  describe('abrir na hora (#326)', () => {
    it('quem já entrou no aparelho abre o app sem esperar o servidor', async () => {
      await prepararParaOUsuario(USUARIO)
      // O servidor demora (acordando, rede lenta): só responde quando o teste deixar.
      let responder = () => {}
      const resposta = new Promise<void>((resolver) => (responder = resolver))
      servidor.use(...respostasPadrao())
      servidor.use(
        http.get(`${API}/eu`, async () => {
          await resposta
          return HttpResponse.json(USUARIO)
        }),
      )

      renderizarApp('/', CARREGANDO)

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Lançar' }),
      ).toBeInTheDocument()
      expect(screen.queryByText('Carregando…')).toBeNull()
      responder()
    })

    it('se o servidor responde que a sessão venceu, leva ao login avisando', async () => {
      await prepararParaOUsuario(USUARIO)
      servidor.use(...respostasPadrao())
      servidor.use(
        http.get(`${API}/eu`, () => problema(401, 'Não autenticado', 'Entre.')),
      )

      const { roteador } = renderizarApp('/mes', CARREGANDO)

      expect(
        await screen.findByText('Sua sessão expirou. Entre de novo.'),
      ).toBeInTheDocument()
      expect(roteador.state.location.pathname).toBe('/entrar')
    })

    it('na Conta, conferindo não avisa falta de conexão e libera trocar senha ao confirmar', async () => {
      await prepararParaOUsuario(USUARIO)
      let responder = () => {}
      const resposta = new Promise<void>((resolver) => (responder = resolver))
      servidor.use(...respostasPadrao())
      servidor.use(
        http.get(`${API}/eu`, async () => {
          await resposta
          return HttpResponse.json(USUARIO)
        }),
      )

      renderizarApp('/conta', CARREGANDO)

      expect(await screen.findByText(USUARIO.email)).toBeInTheDocument()
      expect(screen.queryByText(/Sem conexão/)).toBeNull()
      expect(screen.queryByRole('link', { name: 'Trocar senha' })).toBeNull()

      responder()

      expect(
        await screen.findByRole('link', { name: 'Trocar senha' }),
      ).toBeInTheDocument()
    })

    it('na Conta, sem resposta do servidor, avisa a falta de conexão', async () => {
      await prepararParaOUsuario(USUARIO)
      servidor.use(...respostasPadrao())
      servidor.use(http.get(`${API}/eu`, () => HttpResponse.error()))

      renderizarApp('/conta', CARREGANDO)

      expect(
        await screen.findByText(/Sem conexão: sua sessão será conferida/),
      ).toBeInTheDocument()
    })
  })

  it('ao abrir com a sessão de outra conta no aparelho, apaga o que ela não enviou e avisa', async () => {
    await prepararParaOUsuario({
      id: 'outra-pessoa',
      email: 'x@email.com',
      nome: null,
      avatar: 'iniciais:cinza',
    })
    await guardarNaFila({
      id: 'a',
      valor: 5,
      data: '2026-11-05',
      categoriaId: 'c',
    })
    servidor.use(...respostasPadrao())

    renderizarApp('/mes', CARREGANDO)

    expect(
      await screen.findByText(
        '1 lançamento não enviado da conta anterior foi descartado.',
      ),
    ).toBeInTheDocument()
    await waitFor(async () => expect(await lerFila()).toEqual([]))
  })

  it('sem conexão e sem ninguém no aparelho, pede para entrar e explica', async () => {
    servidor.use(http.get(`${API}/eu`, () => HttpResponse.error()))

    renderizarApp('/', CARREGANDO)

    expect(
      await screen.findByText(/Sem conexão com o servidor/),
    ).toBeInTheDocument()
  })

  it('uma sessão que vence no meio do uso leva ao login, avisando', async () => {
    servidor.use(
      ...respostasPadrao(),
      http.get(`${API}/eu`, () => problema(401, 'Não autenticado', 'Entre.')),
    )

    // Parte já logado; a conferência que roda ao abrir descobre que a sessão venceu.
    renderizarApp('/mes')

    expect(
      await screen.findByText('Sua sessão expirou. Entre de novo.'),
    ).toBeInTheDocument()
  })

  describe('cópia para usar sem internet (#335, ADR-0041)', () => {
    it('ao confirmar a sessão, baixa e guarda a cópia', async () => {
      servidor.use(
        ...respostasPadrao(),
        http.get(`${API}/eu/copia-offline`, () =>
          HttpResponse.json(COPIA_VAZIA),
        ),
      )

      renderizarApp('/mes', CARREGANDO)

      await waitFor(async () => expect(await lerInfo()).toBeDefined())
    })

    it('com "Ver sem internet" desligado, não guarda a cópia', async () => {
      salvarVerSemInternet(false)
      let pedidos = 0
      servidor.use(
        ...respostasPadrao(),
        http.get(`${API}/eu/copia-offline`, () => {
          pedidos += 1
          return HttpResponse.json(COPIA_VAZIA)
        }),
      )

      renderizarApp('/', CARREGANDO)

      // A sessão foi confirmada (quem entrou ficou guardado no aparelho)...
      await waitFor(async () =>
        expect(await lerUsuarioDoAparelho()).toEqual(USUARIO),
      )
      // ...e, mesmo assim, a cópia não foi pedida.
      await new Promise((resolver) => setTimeout(resolver, 50))
      expect(pedidos).toBe(0)
      expect(await lerInfo()).toBeUndefined()
    })

    it('a sessão encerrada pelo servidor apaga a cópia e avisa na tela de entrar', async () => {
      await prepararParaOUsuario(USUARIO)
      await guardarNaFila({
        id: 'pendente',
        valor: 10,
        data: '2026-12-10',
        categoriaId: MERCADO.id,
      })
      await guardarCopia(COPIA_VAZIA)
      servidor.use(
        ...respostasPadrao(),
        http.get(`${API}/eu`, () => problema(401, 'Não autenticado', 'Entre.')),
      )

      renderizarApp('/mes')

      expect(
        await screen.findByText(
          'Sua sessão terminou. Por segurança, os dados guardados neste aparelho foram apagados. Entre de novo para ver tudo.',
        ),
      ).toBeInTheDocument()
      expect(await lerInfo()).toBeUndefined()
      // A fila de não enviados continua (ADR-0027).
      expect(await lerFila()).toHaveLength(1)
    })
  })

  describe('entrar', () => {
    it('com e-mail e senha corretos, entra e vai para a tela inicial', async () => {
      let recebido: unknown
      semSessao()
      servidor.use(
        http.post(`${API}/auth/entrar`, async ({ request }) => {
          recebido = await request.json()
          return HttpResponse.json(USUARIO)
        }),
      )
      const { usuario, roteador } = renderizarApp('/entrar', ANONIMO)

      await usuario.type(screen.getByLabelText('E-mail'), ' ana@email.com ')
      await usuario.type(screen.getByLabelText('Senha'), 'uma senha longa')
      await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Lançar' }),
      ).toBeInTheDocument()
      expect(recebido).toEqual({
        email: 'ana@email.com',
        senha: 'uma senha longa',
      })
      expect(roteador.state.location.pathname).toBe('/')
    })

    it('confere os campos antes de enviar', async () => {
      semSessao()
      const { usuario } = renderizarApp('/entrar', ANONIMO)

      await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

      expect(screen.getByText('Informe o e-mail.')).toBeInTheDocument()
      expect(screen.getByText('Informe a senha.')).toBeInTheDocument()
    })

    it('mostra a mensagem do servidor quando a senha está errada', async () => {
      semSessao()
      servidor.use(
        http.post(`${API}/auth/entrar`, () =>
          problema(401, 'Credenciais inválidas', 'E-mail ou senha inválidos.'),
        ),
      )
      const { usuario } = renderizarApp('/entrar', ANONIMO)

      await usuario.type(screen.getByLabelText('E-mail'), 'ana@email.com')
      await usuario.type(screen.getByLabelText('Senha'), 'errada')
      await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'E-mail ou senha inválidos.',
      )
    })

    it('sem ter confirmado o e-mail, leva para "Confira seu e-mail" (#364)', async () => {
      semSessao()
      servidor.use(
        http.post(`${API}/auth/entrar`, () =>
          problema(403, 'E-mail não confirmado', 'Confirme seu e-mail.'),
        ),
      )
      const { usuario } = renderizarApp('/entrar', ANONIMO)

      await usuario.type(screen.getByLabelText('E-mail'), 'ana@email.com')
      await usuario.type(screen.getByLabelText('Senha'), 'uma senha longa')
      await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Confira seu e-mail',
        }),
      ).toBeInTheDocument()
      expect(screen.getByText('ana@email.com')).toBeInTheDocument()
    })

    it('mostra o tempo de espera quando há tentativas demais (429)', async () => {
      semSessao()
      servidor.use(
        http.post(`${API}/auth/entrar`, () =>
          problema(
            429,
            'Muitas tentativas',
            'Muitas tentativas de login. Tente de novo em 5 minuto(s).',
          ),
        ),
      )
      const { usuario } = renderizarApp('/entrar', ANONIMO)

      await usuario.type(screen.getByLabelText('E-mail'), 'ana@email.com')
      await usuario.type(screen.getByLabelText('Senha'), 'qualquer')
      await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('5 minuto(s)')
    })

    it('entrando com outra conta, apaga o que a anterior não enviou e avisa', async () => {
      await prepararParaOUsuario({
        id: 'outra-pessoa',
        email: 'x@email.com',
        nome: null,
        avatar: 'iniciais:cinza',
      })
      await guardarNaFila({
        id: 'a',
        valor: 5,
        data: '2026-11-05',
        categoriaId: 'c',
      })
      semSessao()
      servidor.use(
        http.post(`${API}/auth/entrar`, () => HttpResponse.json(USUARIO)),
      )
      const { usuario } = renderizarApp('/entrar', ANONIMO)

      await usuario.type(screen.getByLabelText('E-mail'), 'ana@email.com')
      await usuario.type(screen.getByLabelText('Senha'), 'uma senha longa')
      await usuario.click(screen.getByRole('button', { name: 'Entrar' }))
      // A pessoa nova ainda não viu a apresentação (#433); o aviso espera por ela.
      await usuario.click(await screen.findByRole('button', { name: 'Pular' }))

      expect(
        await screen.findByText(
          '1 lançamento não enviado da conta anterior foi descartado.',
        ),
      ).toBeInTheDocument()
      await waitFor(async () => expect(await lerFila()).toEqual([]))
    })
  })

  describe('criar conta', () => {
    async function preencherECriar(usuario: UserEvent) {
      await usuario.type(screen.getByLabelText('Seu nome'), ' Ana ')
      await usuario.type(screen.getByLabelText('E-mail'), ' ana@email.com ')
      await usuario.type(screen.getByLabelText('Senha'), 'uma senha longa')
      await usuario.type(
        screen.getByLabelText('Repita a senha'),
        'uma senha longa',
      )
      await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
    }

    it('cria a conta e leva para "Confira seu e-mail", sem entrar (#364)', async () => {
      let recebido: unknown
      semSessao()
      servidor.use(
        http.post(`${API}/auth/cadastro`, async ({ request }) => {
          recebido = await request.json()
          return new HttpResponse(null, { status: 204 })
        }),
      )
      const { usuario, roteador } = renderizarApp('/criar-conta', ANONIMO)

      await preencherECriar(usuario)

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Confira seu e-mail',
        }),
      ).toBeInTheDocument()
      expect(screen.getByText('ana@email.com')).toBeInTheDocument()
      expect(recebido).toEqual({
        nome: 'Ana',
        email: 'ana@email.com',
        senha: 'uma senha longa',
      })
      // O e-mail não vai para o endereço, que fica no histórico do navegador.
      expect(roteador.state.location.pathname).toBe('/confira-seu-email')
      expect(roteador.state.location.search).toBe('')
    })

    it('na demonstração, que não manda e-mail, já entra (ADR-0030)', async () => {
      vi.stubEnv('MODE', 'demonstracao')
      onTestFinished(() => {
        vi.unstubAllEnvs()
      })
      semSessao()
      servidor.use(
        http.post(
          `${API}/auth/cadastro`,
          () => new HttpResponse(null, { status: 204 }),
        ),
        http.post(`${API}/auth/entrar`, () => HttpResponse.json(USUARIO)),
      )
      const { usuario } = renderizarApp('/criar-conta', ANONIMO)

      await preencherECriar(usuario)

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Lançar' }),
      ).toBeInTheDocument()
    })

    it('recusa senha curta e senhas diferentes sem falar com o servidor', async () => {
      semSessao()
      const { usuario } = renderizarApp('/criar-conta', ANONIMO)

      await usuario.type(screen.getByLabelText('Seu nome'), ' Ana ')
      await usuario.type(screen.getByLabelText('E-mail'), 'ana@email.com')
      await usuario.type(screen.getByLabelText('Senha'), 'curta')
      await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
      expect(screen.getByText('Use ao menos 8 caracteres.')).toBeInTheDocument()

      await usuario.clear(screen.getByLabelText('Senha'))
      await usuario.type(screen.getByLabelText('Senha'), 'uma senha longa')
      await usuario.type(screen.getByLabelText('Repita a senha'), 'outra coisa')
      await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
      expect(screen.getByText('As senhas não são iguais.')).toBeInTheDocument()
    })

    it('pede o nome sem falar com o servidor, e mostra o erro do servidor no campo (#193)', async () => {
      semSessao()
      servidor.use(
        http.post(`${API}/auth/cadastro`, () =>
          HttpResponse.json(
            {
              status: 400,
              title: 'Dados inválidos',
              detail: 'Confira os campos.',
              erros: [{ campo: 'nome', mensagem: 'O nome é obrigatório.' }],
            },
            {
              status: 400,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
        ),
      )
      const { usuario } = renderizarApp('/criar-conta', ANONIMO)

      await usuario.type(screen.getByLabelText('E-mail'), 'ana@email.com')
      await usuario.type(screen.getByLabelText('Senha'), 'uma senha longa')
      await usuario.type(
        screen.getByLabelText('Repita a senha'),
        'uma senha longa',
      )
      await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
      expect(screen.getByText('Informe seu nome.')).toBeInTheDocument()

      await usuario.type(screen.getByLabelText('Seu nome'), 'a'.repeat(61))
      await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
      expect(
        screen.getByText('Use no máximo 60 caracteres.'),
      ).toBeInTheDocument()

      await usuario.clear(screen.getByLabelText('Seu nome'))
      await usuario.type(screen.getByLabelText('Seu nome'), 'Ana')
      await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
      expect(
        await screen.findByText('O nome é obrigatório.'),
      ).toBeInTheDocument()
    })

    it('mostra o limite de contas novas (429)', async () => {
      semSessao()
      servidor.use(
        http.post(`${API}/auth/cadastro`, () =>
          problema(429, 'Muitas contas novas', 'Tente de novo em 42 minutos.'),
        ),
      )
      const { usuario } = renderizarApp('/criar-conta', ANONIMO)

      await preencherECriar(usuario)

      expect(await screen.findByRole('alert')).toHaveTextContent('42 minutos')
    })
  })
})
