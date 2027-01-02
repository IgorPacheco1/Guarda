import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buscarUsuarioAtual,
  cadastrar,
  entrar,
  excluirConta,
  sair,
  trocarSenha,
} from '../api/auth.ts'
import {
  arquivarCartao,
  atualizarCartao,
  buscarCartao,
  buscarFatura,
  criarCartao,
  desfazerPagamentoDaFatura,
  excluirCartao,
  listarCartoes,
  listarFaturasDoPeriodo,
  pagarFatura,
} from '../api/cartoes.ts'
import {
  atualizarCompra,
  buscarCompra,
  excluirCompra,
  lancarCompra,
} from '../api/compras.ts'
import {
  atualizarCategoria,
  buscarCategoria,
  criarCategoria,
  excluirCategoria,
  listarCategorias,
} from '../api/categorias.ts'
import { ErroDaApi } from '../api/cliente.ts'
import { buscarEstatisticas } from '../api/conta.ts'
import {
  atualizarConta,
  baixarCalendario,
  buscarConta,
  criarConta,
  desfazerPagamento,
  excluirConta as excluirContaAPagar,
  listarContas,
  listarVencimentos,
  pagarConta,
} from '../api/contas.ts'
import { contasEmAberto, textoDaRepeticao } from '../contas/vencimentos.ts'
import { baixarMeusDados } from '../api/exportacao.ts'
import { confirmarImportacao, fazerPrevia } from '../api/importacao.ts'
import {
  arquivarMeta,
  atualizarMeta,
  buscarGuardado,
  buscarMeta,
  criarMeta,
  desfazerMovimento,
  excluirMeta,
  listarMetas,
  listarMovimentos,
  movimentarMeta,
} from '../api/metas.ts'
import {
  buscarOrcamento,
  definirLimite,
  tirarLimite,
} from '../api/orcamento.ts'
import { baixarPdfDoMes } from '../api/relatorios.ts'
import {
  buscarResumo,
  buscarResumoDiario,
  buscarResumoMensal,
} from '../api/resumo.ts'
import { buscarSaldo } from '../api/saldo.ts'
import {
  atualizarTransacao,
  buscarTransacao,
  criarTransacao,
  excluirTransacao,
  listarTransacoes,
} from '../api/transacoes.ts'
import { mesAtual, mesVizinho, periodoDoMes } from '../formatacao/datas.ts'
import { servidor } from '../testes/servidor.ts'
import { calendarioDeExemplo, respostasDaDemonstracao } from './api.ts'
import {
  criarBancoDeExemplo,
  idDaCategoria,
  USUARIO_DE_EXEMPLO,
  type BancoDaDemonstracao,
} from './banco.ts'

const NOVEMBRO = { de: '2026-11-01', ate: '2026-11-30' }
const MERCADO = idDaCategoria('Mercado')
const SALARIO = idDaCategoria('Salário')

/** O status do erro que a promessa devolveu (ou falha o teste, se ela não falhar). */
async function statusDoErro(promessa: Promise<unknown>): Promise<number> {
  const erro = await promessa.then(
    () => {
      throw new Error('era para dar erro')
    },
    (falha: unknown) => falha,
  )
  expect(erro).toBeInstanceOf(ErroDaApi)
  return (erro as ErroDaApi).status
}

describe('API da demonstração (#162)', () => {
  let banco: BancoDaDemonstracao

  beforeEach(() => {
    // "Hoje" fixo: quarta, 18/11/2026. Os dados de exemplo e as "mais usadas" dependem da data.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 18, 10, 0))
    banco = criarBancoDeExemplo()
    servidor.use(...respostasDaDemonstracao(banco))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('dados de exemplo', () => {
    it('tem três meses de lançamentos, sem nada depois de hoje', () => {
      const meses = new Set(banco.transacoes.map((t) => t.data.slice(0, 7)))
      expect([...meses].sort()).toEqual(['2026-09', '2026-10', '2026-11'])
      expect(banco.transacoes.every((t) => t.data <= '2026-11-18')).toBe(true)
    })

    it('usa as categorias do sistema e varia os valores de um mês para o outro', () => {
      expect(banco.categorias.every((c) => c.sistema)).toBe(true)
      const feiras = banco.transacoes
        .filter((t) => t.descricao === 'Feira')
        .map((t) => t.valor)
      expect(new Set(feiras).size).toBe(feiras.length)
      const salarios = banco.transacoes
        .filter((t) => t.categoria.id === SALARIO)
        .map((t) => t.valor)
      expect(new Set(salarios)).toEqual(new Set([4800]))
    })
  })

  describe('sessão', () => {
    it('já começa logada; sair e entrar de novo com qualquer e-mail', async () => {
      expect(await buscarUsuarioAtual()).toEqual(USUARIO_DE_EXEMPLO)

      await sair()
      expect(await statusDoErro(buscarUsuarioAtual())).toBe(401)
      expect(
        await statusDoErro(trocarSenha({ senhaAtual: 'a', novaSenha: 'b' })),
      ).toBe(401)

      const usuario = await entrar({ email: 'eu@teste.com', senha: 'x' })
      // Entrar não manda o nome: fica o da pessoa de exemplo (#193).
      expect(usuario.nome).toBe('Pessoa de exemplo')
      expect(usuario.email).toBe('eu@teste.com')
      expect(await buscarUsuarioAtual()).toEqual(usuario)
      await trocarSenha({ senhaAtual: 'x', novaSenha: 'outra-senha' })
    })

    it('criar conta entra direto; excluir a conta sai e volta aos dados de exemplo', async () => {
      await cadastrar({
        nome: 'Nova Pessoa',
        email: 'nova@teste.com',
        senha: 'senha-longa',
      })
      const nova = await entrar({
        email: 'nova@teste.com',
        senha: 'senha-longa',
      })
      expect(nova.nome).toBe('Nova Pessoa')
      await excluirTransacao('demonstracao-0-0')

      await excluirConta({ senha: 'senha-longa' })

      expect(banco.logado).toBe(false)
      expect(banco.usuario).toEqual(USUARIO_DE_EXEMPLO)
      expect(banco.transacoes.some((t) => t.id === 'demonstracao-0-0')).toBe(
        true,
      )
    })
  })

  describe('categorias', () => {
    it('lista por tipo e em ordem alfabética, ou as mais usadas primeiro', async () => {
      const todas = await listarCategorias()
      expect(todas[0]).toMatchObject({
        nome: 'Alimentação fora',
        tipo: 'DESPESA',
      })
      expect(todas.at(-1)).toMatchObject({ nome: 'Salário', tipo: 'RECEITA' })

      const receitas = await listarCategorias('RECEITA')
      expect(receitas.every((c) => c.tipo === 'RECEITA')).toBe(true)

      const maisUsadas = await listarCategorias(undefined, 'USO')
      expect(maisUsadas[0].nome).toBe('Mercado')
    })

    it('cria, renomeia (os lançamentos mostram o nome novo) e exclui', async () => {
      const pets = await criarCategoria({ nome: ' Pets ', tipo: 'DESPESA' })
      expect(pets).toMatchObject({ nome: 'Pets', sistema: false })
      expect(await buscarCategoria(pets.id)).toEqual(pets)

      await criarTransacao({
        id: 'racao',
        valor: 80,
        data: '2026-11-18',
        categoriaId: pets.id,
      })
      await atualizarCategoria(pets.id, { nome: 'Animais' })
      expect((await buscarTransacao('racao')).categoria.nome).toBe('Animais')

      // Com lançamento, não dá para excluir; sem, dá.
      expect(await statusDoErro(excluirCategoria(pets.id))).toBe(409)
      await excluirTransacao('racao')
      await excluirCategoria(pets.id)
      expect(await statusDoErro(buscarCategoria(pets.id))).toBe(404)
    })

    it('recusa nome repetido e mudar ou excluir categoria do sistema', async () => {
      expect(
        await statusDoErro(
          criarCategoria({ nome: 'mercado', tipo: 'DESPESA' }),
        ),
      ).toBe(409)
      const pets = await criarCategoria({ nome: 'Pets', tipo: 'DESPESA' })
      expect(
        await statusDoErro(atualizarCategoria(pets.id, { nome: 'Lazer' })),
      ).toBe(409)
      expect(
        await statusDoErro(atualizarCategoria(MERCADO, { nome: 'Feira' })),
      ).toBe(409)
      expect(await statusDoErro(excluirCategoria(MERCADO))).toBe(409)
      expect(
        await statusDoErro(atualizarCategoria('nao-existe', { nome: 'X' })),
      ).toBe(404)
      expect(await statusDoErro(excluirCategoria('nao-existe'))).toBe(404)
    })
  })

  describe('transações', () => {
    it('lista o período da mais recente para a mais antiga, em páginas', async () => {
      const primeira = await listarTransacoes({
        periodo: NOVEMBRO,
        tamanho: 3,
      })
      expect(primeira.itens.map((t) => t.data)).toEqual([
        '2026-11-17',
        '2026-11-14',
        '2026-11-12',
      ])
      expect(primeira.temMais).toBe(true)

      const ultima = await listarTransacoes({
        periodo: NOVEMBRO,
        tamanho: 3,
        pagina: 3,
      })
      expect(ultima.itens.map((t) => t.data)).toEqual([
        '2026-11-03',
        '2026-11-01',
      ])
      expect(ultima.temMais).toBe(false)
    })

    it('no mesmo dia, a criada por último aparece primeiro', async () => {
      await criarTransacao({
        id: 'cafe',
        valor: 9,
        data: '2026-11-17',
        categoriaId: MERCADO,
      })
      const pagina = await listarTransacoes({ periodo: NOVEMBRO })
      expect(pagina.itens[0].id).toBe('cafe')
    })

    it('filtra por texto, tipo, categoria e valor', async () => {
      const feira = await listarTransacoes({ descricao: 'FEIRA' })
      expect(feira.itens).toHaveLength(3) // uma por mês
      expect(feira.itens.every((t) => t.descricao === 'Feira')).toBe(true)

      const receitas = await listarTransacoes({
        periodo: NOVEMBRO,
        tipo: 'RECEITA',
      })
      expect(receitas.itens.map((t) => t.categoria.nome)).toEqual(['Salário'])

      const mercado = await listarTransacoes({
        periodo: NOVEMBRO,
        categoriaId: MERCADO,
        valorMinimo: 100,
        valorMaximo: 400,
      })
      expect(mercado.itens.map((t) => t.descricao)).toEqual(['Compra do mês'])
    })

    it('cria sem duplicar no reenvio, edita, exclui e recusa reenviar o excluído', async () => {
      const nova = {
        id: 'almoco',
        valor: 32.5,
        data: '2026-11-18',
        descricao: '  Almoço ',
        categoriaId: idDaCategoria('Alimentação fora'),
      }
      const criada = await criarTransacao(nova)
      expect(criada).toMatchObject({ descricao: 'Almoço', valor: 32.5 })
      await criarTransacao(nova)
      expect(banco.transacoes.filter((t) => t.id === 'almoco')).toHaveLength(1)

      const editada = await atualizarTransacao('almoco', {
        valor: 40,
        data: '2026-11-17',
        descricao: '',
        categoriaId: MERCADO,
      })
      expect(editada).toMatchObject({
        valor: 40,
        descricao: null,
        categoria: { nome: 'Mercado' },
      })

      await excluirTransacao('almoco')
      expect(await statusDoErro(buscarTransacao('almoco'))).toBe(404)
      expect(await statusDoErro(criarTransacao(nova))).toBe(410)
    })

    it('sem id, cria um; categoria inexistente e transação inexistente dão erro', async () => {
      const semId = await criarTransacao({
        valor: 1,
        data: '2026-11-18',
        categoriaId: MERCADO,
      })
      expect(semId.id).toBeTruthy()
      expect(
        await statusDoErro(
          criarTransacao({ valor: 1, data: '2026-11-18', categoriaId: 'x' }),
        ),
      ).toBe(400)
      expect(
        await statusDoErro(
          atualizarTransacao(semId.id, {
            valor: 1,
            data: '2026-11-18',
            categoriaId: 'x',
          }),
        ),
      ).toBe(400)
      expect(
        await statusDoErro(
          atualizarTransacao('nao-existe', {
            valor: 1,
            data: '2026-11-18',
            categoriaId: MERCADO,
          }),
        ),
      ).toBe(404)
      expect(await statusDoErro(excluirTransacao('nao-existe'))).toBe(404)
    })
  })

  it('calcula as estatísticas do perfil a partir dos lançamentos (#194)', async () => {
    const [a, b] = banco.transacoes
    // Hoje (18/11) e ontem seguidos; o dia 15 fica depois de um buraco.
    banco.transacoes = [
      { ...a, id: '1', data: '2026-11-18' },
      { ...a, id: '2', data: '2026-11-17' },
      { ...b, id: '3', data: '2026-11-15' },
    ]

    expect(await buscarEstatisticas()).toEqual({
      desde: '2026-11-15',
      sequenciaDeDias: 2,
      totalDeLancamentos: 3,
      totalDeCategorias: a.categoria.id === b.categoria.id ? 1 : 2,
    })

    banco.transacoes = []
    expect(await buscarEstatisticas()).toEqual({
      desde: '2026-11-18',
      sequenciaDeDias: 0,
      totalDeLancamentos: 0,
      totalDeCategorias: 0,
    })
  })

  it('sem lançamento hoje, a sequência conta a partir de ontem (#194)', async () => {
    const [a] = banco.transacoes
    banco.transacoes = [{ ...a, id: '1', data: '2026-11-17' }]

    expect((await buscarEstatisticas()).sequenciaDeDias).toBe(1)
  })

  it('muda o nome e o avatar do perfil; o que não vem fica como está (#193)', async () => {
    const mudar = (corpo: object) =>
      fetch('http://localhost/api/v1/eu/perfil', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      }).then((resposta) => resposta.json())

    expect(await mudar({ avatar: 'iniciais:roxo' })).toMatchObject({
      nome: 'Pessoa de exemplo',
      avatar: 'iniciais:roxo',
    })
    expect(await mudar({ nome: '  Ana  ' })).toMatchObject({
      nome: 'Ana',
      avatar: 'iniciais:roxo',
    })
    banco.logado = false
    const semLogin = await fetch('http://localhost/api/v1/eu/perfil', {
      method: 'PATCH',
      body: '{}',
    })
    expect(semLogin.status).toBe(401)
  })

  it('exportar devolve um .zip de exemplo, e só com login (#269)', async () => {
    const arquivo = await baixarMeusDados()

    expect(arquivo.nome).toBe('guarda-dados-demonstracao.zip')
    const bytes = new Uint8Array(await arquivo.conteudo.arrayBuffer())
    // Todo .zip começa com "PK" e os bytes 3 e 4.
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])

    banco.logado = false
    expect(await statusDoErro(baixarMeusDados())).toBe(401)
  })

  it('o PDF do mês é um PDF de exemplo, e só com login (#271)', async () => {
    const arquivo = await baixarPdfDoMes('2026-11')

    expect(arquivo.nome).toBe('guarda-2026-11.pdf')
    expect(await arquivo.conteudo.slice(0, 5).text()).toBe('%PDF-')

    banco.logado = false
    expect(await statusDoErro(baixarPdfDoMes('2026-11'))).toBe(401)
  })

  it('a prévia da importação é um extrato de exemplo com os três casos, e só com login (#277)', async () => {
    const previa = await fazerPrevia(
      new File(['qualquer coisa'], 'extrato.ofx'),
    )

    expect(previa.origem).toBe('Extrato de exemplo')
    expect(previa.lancamentos.map((l) => l.situacao)).toEqual([
      'NOVO',
      'NOVO',
      'NOVO',
      'TALVEZ_JA_LANCADO',
      'JA_IMPORTADO',
    ])
    expect(previa.de <= previa.ate).toBe(true)
    expect(previa.ate <= '2026-11-18').toBe(true)
    const parecida = previa.lancamentos[3]
    expect(parecida.parecido).toBeDefined()
    expect(banco.transacoes.some((t) => t.id === parecida.parecido?.id)).toBe(
      true,
    )
    for (const linha of previa.lancamentos) {
      expect(linha.categoriaSugerida.tipo).toBe(linha.tipo)
    }

    banco.logado = false
    expect(
      await statusDoErro(fazerPrevia(new File(['x'], 'extrato.ofx'))),
    ).toBe(401)
  })

  it('sem lançamentos no banco, a prévia de exemplo não tem o "talvez já lançado"', async () => {
    banco.transacoes = []

    const previa = await fazerPrevia(new File(['x'], 'extrato.ofx'))

    expect(previa.lancamentos).toHaveLength(4)
    expect(
      previa.lancamentos.some((l) => l.situacao === 'TALVEZ_JA_LANCADO'),
    ).toBe(false)
  })

  it('salvar a importação cria os lançamentos e ignora os já importados (#278)', async () => {
    const previa = await fazerPrevia(new File(['x'], 'extrato.ofx'))
    const [padaria, , , parecida] = previa.lancamentos
    const antes = banco.transacoes.length
    const lancamentos = [padaria, parecida].map((linha) => ({
      valor: linha.valor,
      data: linha.data,
      descricao: linha.descricao,
      categoriaId: linha.categoriaSugerida.id,
      idExterno: linha.idExterno,
    }))

    const resultado = await confirmarImportacao(lancamentos)

    expect(resultado.salvos).toBe(2)
    expect(resultado.ignorados).toBe(0)
    expect(resultado.despesas + resultado.receitas).toBeCloseTo(
      padaria.valor + parecida.valor,
    )
    expect(banco.transacoes).toHaveLength(antes + 2)
    expect(
      banco.transacoes.some(
        (t) => t.descricao === 'PADARIA PÃO DOURADO' && t.valor === 12.5,
      ),
    ).toBe(true)

    // De novo: a padaria (com idExterno) é ignorada e a prévia já a mostra como importada.
    const deNovo = await confirmarImportacao([lancamentos[0]])
    expect(deNovo).toEqual({
      salvos: 0,
      ignorados: 1,
      levadosParaOCartao: 0,
      receitas: 0,
      despesas: 0,
    })
    const outraPrevia = await fazerPrevia(new File(['x'], 'extrato.ofx'))
    expect(outraPrevia.lancamentos[0].situacao).toBe('JA_IMPORTADO')
  })

  it('salvar a importação com uma receita soma nas receitas; categoria inexistente não salva nada', async () => {
    const salario = banco.categorias.find((c) => c.tipo === 'RECEITA')!
    const antes = banco.transacoes.length

    const resultado = await confirmarImportacao([
      { valor: 100, data: '2026-11-10', categoriaId: salario.id },
    ])
    expect(resultado).toEqual({
      salvos: 1,
      ignorados: 0,
      levadosParaOCartao: 0,
      receitas: 100,
      despesas: 0,
    })

    expect(
      await statusDoErro(
        confirmarImportacao([
          { valor: 1, data: '2026-11-10', categoriaId: salario.id },
          { valor: 1, data: '2026-11-10', categoriaId: 'nao-existe' },
        ]),
      ),
    ).toBe(400)
    expect(banco.transacoes).toHaveLength(antes + 1)

    banco.logado = false
    expect(
      await statusDoErro(
        confirmarImportacao([
          { valor: 1, data: '2026-11-10', categoriaId: salario.id },
        ]),
      ),
    ).toBe(401)
  })

  it('qualquer outro pedido para a API recebe um erro, sem sair do navegador', async () => {
    const resposta = await fetch('http://localhost/api/v1/qualquer-coisa')

    expect(resposta.status).toBe(501)
  })

  describe('saldo e resumo', () => {
    it('somam o período, com o percentual de cada categoria no seu tipo', async () => {
      // Novembro até o dia 18: salário 4800; despesas dos dias 1, 3, 8, 10, 12, 14 e 17.
      const despesas = 92.5 + 312.4 + 120 + 1450 + 189.9 + 64.9 + 86.3
      expect(await buscarSaldo(NOVEMBRO)).toEqual({
        ...NOVEMBRO,
        receitas: 4800,
        despesas: Math.round(despesas * 100) / 100,
        saldo: Math.round((4800 - despesas) * 100) / 100,
      })

      const resumo = await buscarResumo(NOVEMBRO)
      expect(resumo.receitas.categorias).toEqual([
        {
          id: SALARIO,
          nome: 'Salário',
          icone: 'wallet',
          cor: 'menta',
          total: 4800,
          quantidade: 1,
          percentual: 100,
        },
      ])
      expect(resumo.despesas.categorias[0]).toMatchObject({
        nome: 'Moradia',
        total: 1450,
      })
      expect(
        resumo.despesas.categorias.find((c) => c.id === MERCADO),
      ).toMatchObject({ quantidade: 2, total: 398.7 })
    })

    it('o gasto por dia tem um item por dia, com zero nos dias sem despesa (#189)', async () => {
      const porDia = await buscarResumoDiario(NOVEMBRO)

      expect(porDia.dias).toHaveLength(30)
      expect(porDia.dias[0].data).toBe('2026-11-01')
      expect(porDia.dias[0].total).toBe(92.5)
      expect(porDia.dias[1]).toEqual({ data: '2026-11-02', total: 0 })
      expect(porDia.dias[29].data).toBe('2026-11-30')
      expect(porDia.total).toBe((await buscarSaldo(NOVEMBRO)).despesas)
    })

    it('os totais por mês começam no primeiro lançamento e batem com o saldo (#399)', async () => {
      const { de, meses, saldo } = await buscarResumoMensal({
        ate: '2026-11-30',
      })

      expect(de).toBe('2026-09-01')
      expect(meses.map(({ mes }) => mes)).toEqual([
        '2026-09',
        '2026-10',
        '2026-11',
      ])
      expect(meses[2].despesas).toBe((await buscarSaldo(NOVEMBRO)).despesas)
      expect(saldo).toBe((await buscarSaldo({ de, ate: '2026-11-30' })).saldo)
    })
  })

  describe('orçamento (#440)', () => {
    it('mudar o limite vale do mês em diante, e tirar não apaga o passado', async () => {
      const mes = mesAtual()
      const anterior = mesVizinho(mes, -1)
      const mercado = idDaCategoria('Mercado')
      const limite = async (de: string) =>
        (await buscarOrcamento(de)).categorias.find((c) => c.id === mercado)
          ?.limite
      const mudado = await definirLimite(mes, mercado, 700)

      expect(mudado.categorias.find((c) => c.id === mercado)?.limite).toBe(700)
      expect(await limite(anterior)).toBe(600)
      expect(await limite(mesVizinho(mes, 1))).toBe(700)

      await tirarLimite(mes, mercado)
      expect(await limite(mes)).toBeUndefined()
      expect(await limite(anterior)).toBe(600)
    })

    it('o gasto é o mesmo do resumo do mês', async () => {
      const anterior = mesVizinho(mesAtual(), -1)
      const { categorias } = await buscarOrcamento(anterior)
      const { despesas } = await buscarResumo(periodoDoMes(anterior))

      for (const { id, gasto } of categorias) {
        expect(despesas.categorias.find((c) => c.id === id)?.total).toBe(gasto)
      }
    })
  })

  describe('metas (#444)', () => {
    it('começa com uma viagem com prazo e uma reserva sem', async () => {
      const metas = await listarMetas()
      expect(
        metas.map((m) => [m.nome, m.guardado, m.percentual, m.prazo, m.porMes]),
      ).toEqual([
        ['Viagem para a praia', 1200, 40, '2027-04', 300],
        ['Reserva', 750, 15, null, null],
      ])

      const movimentos = await listarMovimentos(metas[0].id)
      expect(movimentos.map((m) => `${m.tipo} ${m.valor} ${m.data}`)).toEqual([
        'GUARDAR 300 2026-11-01',
        'GUARDAR 300 2026-10-05',
        'RETIRAR 100 2026-09-20',
        'GUARDAR 700 2026-09-05',
      ])
    })

    it('guarda, retira e desfaz, sem mudar o saldo (#445)', async () => {
      const mes = periodoDoMes(mesAtual())
      const saldo = await buscarSaldo(mes)
      const [{ id }] = await listarMetas()
      expect(await buscarGuardado(mes)).toMatchObject({
        guardado: 300,
        temMetas: true,
      })
      const mover = (
        movimento: string,
        tipo: 'GUARDAR' | 'RETIRAR',
        valor: number,
      ) =>
        movimentarMeta(id, { id: movimento, tipo, valor, data: '2026-11-18' })

      expect((await mover('a', 'GUARDAR', 1800)).alcancada).toBe(true)
      // O mesmo id de novo não guarda duas vezes.
      expect((await mover('a', 'GUARDAR', 1800)).guardado).toBe(3000)
      await expect(mover('b', 'RETIRAR', 3000.01)).rejects.toMatchObject({
        status: 400,
      })
      expect((await mover('c', 'RETIRAR', 2000)).guardado).toBe(1000)
      expect((await buscarGuardado(mes)).guardado).toBe(100)
      await expect(desfazerMovimento(id, 'a')).rejects.toMatchObject({
        status: 409,
      })

      await desfazerMovimento(id, 'c')
      await desfazerMovimento(id, 'a')
      expect((await buscarMeta(id)).guardado).toBe(1200)
      expect(await buscarSaldo(mes)).toEqual(saldo)
    })

    it('cria, edita, arquiva e exclui', async () => {
      const criada = await criarMeta({ nome: ' Celular ', valor: 2000 })
      expect(criada).toMatchObject({
        nome: 'Celular',
        icone: 'piggy-bank',
        cor: 'azul',
        prazo: null,
        guardado: 0,
      })

      await atualizarMeta(criada.id, {
        nome: 'Celular',
        valor: 1000,
        prazo: '2026-12',
      })
      expect((await buscarMeta(criada.id)).porMes).toBe(500)

      const [primeira] = await listarMetas()
      await arquivarMeta(primeira.id, true)
      expect((await listarMetas()).at(-1)?.id).toBe(primeira.id)

      await excluirMeta(criada.id)
      await expect(buscarMeta(criada.id)).rejects.toMatchObject({ status: 404 })
    })
  })

  describe('contas (#305)', () => {
    const PERIODO = { de: '2026-10-01', ate: '2027-11-18' }
    const situacoes = async () =>
      (await listarVencimentos(PERIODO)).map(
        (v) => `${v.descricao} ${v.vencimento} ${v.situacao}`,
      )

    it('tem uma conta de cada repetição e uma atrasada, contadas a partir de hoje', async () => {
      const vencimentos = await listarVencimentos(PERIODO)
      const { atrasadas, estaSemana, maisAdiante } = contasEmAberto(
        vencimentos,
        '2026-11-18',
      )

      expect(atrasadas.map((v) => v.descricao)).toEqual(['Conta de luz'])
      expect(estaSemana.map((v) => `${v.descricao} ${v.vencimento}`)).toEqual([
        'Internet 2026-11-18',
        'Salário 2026-11-21',
      ])
      expect(
        maisAdiante.map((v) => `${v.descricao} ${textoDaRepeticao(v)}`),
      ).toEqual(['Financiamento do carro Parcela 3 de 10', 'IPVA Todo ano'])
      // As duas primeiras parcelas estão pagas, com o lançamento no Mês.
      const pagas = vencimentos.filter((v) => v.situacao === 'PAGA')
      expect(pagas.map((v) => v.vencimento)).toEqual(['2026-10-28'])
      expect(
        await buscarTransacao(pagas[0].pagamento!.transacaoId),
      ).toMatchObject({ valor: 310, descricao: 'Financiamento do carro' })
    })

    it('cadastra, edita e exclui uma conta', async () => {
      const criada = await criarConta({
        descricao: ' Academia ',
        valor: 120,
        categoriaId: idDaCategoria('Saúde'),
        primeiroVencimento: '2026-11-25',
        repeticao: 'PARCELADA',
        parcelas: 3,
      })
      expect(criada).toMatchObject({
        descricao: 'Academia',
        ultimoVencimento: '2027-01-25',
        categoria: { nome: 'Saúde', tipo: 'DESPESA' },
      })
      expect(await buscarConta(criada.id)).toEqual(criada)

      const editada = await atualizarConta(criada.id, {
        descricao: 'Academia',
        valor: 130,
        categoriaId: idDaCategoria('Saúde'),
        primeiroVencimento: '2026-11-25',
        repeticao: 'MENSAL',
      })
      expect(editada).toMatchObject({
        valor: 130,
        parcelas: null,
        ultimoVencimento: null,
      })
      expect((await listarContas()).map((c) => c.descricao)).toContain(
        'Academia',
      )

      await excluirContaAPagar(criada.id)
      expect(await statusDoErro(buscarConta(criada.id))).toBe(404)
    })

    it('a de todo mês com fim numera os meses e não acaba antes de um já pago (#400)', async () => {
      const academia = {
        descricao: 'Academia',
        valor: 99.9,
        categoriaId: idDaCategoria('Saúde'),
        primeiroVencimento: '2026-10-05',
        repeticao: 'MENSAL' as const,
      }
      const criada = await criarConta({ ...academia, meses: 12 })
      expect(criada).toMatchObject({
        meses: 12,
        parcelas: null,
        ultimoVencimento: '2027-09-05',
      })
      const daAcademia = (await listarVencimentos(PERIODO)).filter(
        (v) => v.contaId === criada.id,
      )
      expect(daAcademia).toHaveLength(12)
      expect(textoDaRepeticao(daAcademia[2])).toBe('Todo mês, 3 de 12')

      await pagarConta(criada.id, {
        vencimento: '2026-12-05',
        valor: 99.9,
        data: '2026-11-18',
      })
      expect(
        await statusDoErro(
          atualizarConta(criada.id, { ...academia, meses: 2 }),
        ),
      ).toBe(400)
      expect(
        (await atualizarConta(criada.id, { ...academia, meses: 3 }))
          .ultimoVencimento,
      ).toBe('2026-12-05')
    })

    it('recusa categoria que não existe e parcelas fora de 2 a 120', async () => {
      const conta = {
        descricao: 'X',
        valor: 1,
        categoriaId: 'nao-existe',
        primeiroVencimento: '2026-11-25',
        repeticao: 'MENSAL' as const,
      }
      expect(await statusDoErro(criarConta(conta))).toBe(400)
      expect(
        await statusDoErro(
          criarConta({
            ...conta,
            categoriaId: MERCADO,
            repeticao: 'PARCELADA',
            parcelas: 1,
          }),
        ),
      ).toBe(400)
    })

    it('excluir o lançamento do pagamento libera o vencimento; excluir a conta mantém os lançamentos', async () => {
      await excluirTransacao('demonstracao-pagamento-carro-2')
      expect(await situacoes()).toContain(
        'Financiamento do carro 2026-10-28 ATRASADA',
      )

      await excluirContaAPagar('demonstracao-conta-carro')
      expect((await situacoes()).join()).not.toContain('Financiamento')
      expect(
        await buscarTransacao('demonstracao-pagamento-carro-1'),
      ).toMatchObject({ descricao: 'Financiamento do carro' })
    })

    it('pagar cria o lançamento no Mês; desfazer apaga e a conta volta a ficar em aberto (#307)', async () => {
      const lancamento = await pagarConta('demonstracao-conta-internet', {
        vencimento: '2026-11-18',
        valor: 104.5,
        data: '2026-11-18',
      })
      expect(lancamento).toMatchObject({
        valor: 104.5,
        descricao: 'Internet',
        categoria: { nome: 'Contas da casa' },
      })
      expect(await buscarTransacao(lancamento.id)).toEqual(lancamento)
      expect(await situacoes()).toContain('Internet 2026-11-18 PAGA')
      expect(
        await statusDoErro(
          pagarConta('demonstracao-conta-internet', {
            vencimento: '2026-11-18',
            valor: 1,
            data: '2026-11-18',
          }),
        ),
      ).toBe(409)
      expect(
        await statusDoErro(
          pagarConta('demonstracao-conta-internet', {
            vencimento: '2026-11-19',
            valor: 1,
            data: '2026-11-18',
          }),
        ),
      ).toBe(400)

      await desfazerPagamento('demonstracao-conta-internet', '2026-11-18')

      expect(await situacoes()).toContain('Internet 2026-11-18 EM_ABERTO')
      expect(await statusDoErro(buscarTransacao(lancamento.id))).toBe(404)
      expect(
        await statusDoErro(
          desfazerPagamento('demonstracao-conta-internet', '2026-11-18'),
        ),
      ).toBe(404)
    })

    it('gera um .ics de exemplo com as contas escolhidas (#310)', async () => {
      const arquivo = await baixarCalendario({
        aPagar: true,
        aReceber: false,
        valorNoTitulo: true,
        detalhes: true,
        nome: 'Casa; e trabalho',
      })
      const texto = await arquivo.conteudo.text()

      expect(arquivo.nome).toBe('guarda-contas.ics')
      expect(texto).toMatch(/^BEGIN:VCALENDAR\r\n/)
      expect(texto).toContain('X-WR-CALNAME:Casa\\; e trabalho')
      expect(texto).toContain('SUMMARY:Pagar Internet · R$ 99\\,90')
      expect(texto).toContain('DTSTART;VALUE=DATE:20261118')
      expect(texto).toContain('TRIGGER;RELATED=START:-PT15H')
      expect(texto).not.toContain('Salário')
    })

    it('categoria usada por uma conta não pode ser excluída', async () => {
      const nova = await criarCategoria({ nome: 'Pets', tipo: 'DESPESA' })
      await criarConta({
        descricao: 'Ração',
        valor: 90,
        categoriaId: nova.id,
        primeiroVencimento: '2026-11-25',
        repeticao: 'MENSAL',
      })

      expect(await statusDoErro(excluirCategoria(nova.id))).toBe(409)
    })
  })
})

describe('cartões na demonstração (#406)', () => {
  let banco: BancoDaDemonstracao

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 18, 10, 0))
    banco = criarBancoDeExemplo()
    servidor.use(...respostasDaDemonstracao(banco))
  })
  afterEach(() => vi.useRealTimers())

  it('o principal tem uma fatura fechada para pagar, e o da loja, só a aberta', async () => {
    const [loja, principal] = await listarCartoes()

    expect(principal.apelido).toBe('Cartão principal')
    expect(principal.faturaAPagar).toMatchObject({
      fechamento: '2026-11-15',
      vencimento: '2026-11-23',
      situacao: 'FECHADA',
    })
    expect(principal.faturaAPagar!.total).toBeGreaterThan(0)
    expect(principal.limiteUsado).toBeGreaterThanOrEqual(
      principal.faturaAPagar!.total,
    )
    expect(loja.faturaAPagar).toBeNull()
    expect(loja.faturaAberta.situacao).toBe('ABERTA')
    expect(loja.limite).toBeNull()
  })

  it('em qualquer dia do ano, os exemplos fazem sentido', async () => {
    for (let dia = 0; dia < 366; dia++) {
      vi.setSystemTime(new Date(2027, 0, 1 + dia, 10, 0))
      Object.assign(banco, criarBancoDeExemplo())
      const cartoes = await listarCartoes()
      for (const cartao of cartoes) {
        expect(cartao.faturaAPagar?.situacao).not.toBe('ATRASADA')
        expect(cartao.faturaAberta.situacao).toBe('ABERTA')
      }
    }
  })

  it('cria, edita, arquiva e exclui; com compras, não exclui', async () => {
    const enviado = {
      apelido: ' Novo ',
      cor: 'verde',
      diaFechamento: 28,
      diaVencimento: 5,
      nasProximasContas: true,
    }
    const criado = await criarCartao(enviado)
    expect(criado).toMatchObject({
      apelido: 'Novo',
      limite: null,
      temCompras: false,
      limiteUsado: 0,
    })
    await atualizarCartao(criado.id, { ...enviado, limite: 100 })
    expect((await buscarCartao(criado.id)).limite).toBe(100)
    expect((await arquivarCartao(criado.id, true)).arquivado).toBe(true)
    expect((await listarCartoes()).at(-1)!.id).toBe(criado.id)
    await excluirCartao(criado.id)
    expect(await statusDoErro(buscarCartao(criado.id))).toBe(404)

    expect(
      await statusDoErro(excluirCartao('demonstracao-cartao-principal')),
    ).toBe(409)
    expect(
      await statusDoErro(
        criarCartao({ ...enviado, apelido: '4111 1111 1111 1111' }),
      ),
    ).toBe(400)
  })

  it('lança, edita e exclui uma compra parcelada (#407)', async () => {
    const PRINCIPAL = 'demonstracao-cartao-principal'
    const antes = await buscarCartao(PRINCIPAL)
    const nova = {
      id: 'tenis',
      valor: 100,
      data: '2026-11-18',
      descricao: 'Tênis',
      categoriaId: MERCADO,
      parcelas: 3,
    }

    const compra = await lancarCompra(PRINCIPAL, nova)
    await lancarCompra(PRINCIPAL, nova) // reenvio: não duplica
    expect(compra.parcelas.map((p) => p.valor)).toEqual([33.34, 33.33, 33.33])
    expect(compra.parcelas.map((p) => p.data)).toEqual([
      '2026-11-18',
      '2026-12-18',
      '2027-01-18',
    ])
    expect((await buscarCartao(PRINCIPAL)).limiteUsado).toBeCloseTo(
      antes.limiteUsado + 100,
    )
    const doCartao = await listarTransacoes({
      cartaoId: PRINCIPAL,
      descricao: 'tênis',
    })
    expect(doCartao.itens.map((t) => t.cartao?.parcela)).toEqual([3, 2, 1])

    await atualizarCompra('tenis', {
      ...nova,
      cartaoId: 'demonstracao-cartao-loja',
      valor: 50,
      parcelas: 2,
    })
    const editada = await buscarCompra('tenis')
    expect(editada).toMatchObject({ valor: 50, totalDeParcelas: 2 })
    expect(editada.parcelas).toHaveLength(2)

    await excluirCompra('tenis')
    expect(await statusDoErro(buscarCompra('tenis'))).toBe(404)
    expect((await buscarCartao(PRINCIPAL)).limiteUsado).toBe(antes.limiteUsado)
  })

  it('marca a fatura como paga sem mexer no saldo, e avisa se ela mudar (#408)', async () => {
    const PRINCIPAL = 'demonstracao-cartao-principal'
    const antes = await buscarCartao(PRINCIPAL)
    const { mes, total } = antes.faturaAPagar!
    const saldo = await buscarSaldo(NOVEMBRO)
    const aberta = await buscarFatura(PRINCIPAL, mes)
    expect(aberta.total).toBe(total)
    expect(aberta.compras.length).toBeGreaterThan(0)

    const paga = await pagarFatura(PRINCIPAL, mes, '2026-11-18')
    expect(paga).toMatchObject({ situacao: 'PAGA', totalPago: total })
    expect(await buscarSaldo(NOVEMBRO)).toEqual(saldo)
    const depois = await buscarCartao(PRINCIPAL)
    expect(depois.faturaAPagar).toBeNull()
    expect(depois.limiteUsado).toBeCloseTo(antes.limiteUsado - total)

    await lancarCompra(PRINCIPAL, {
      id: 'depois',
      valor: 10,
      data: '2026-11-18',
      categoriaId: MERCADO,
      parcelas: 1,
      fatura: mes,
    })
    expect((await buscarFatura(PRINCIPAL, mes)).mudouDepoisDePaga).toBe(true)
    expect((await buscarCartao(PRINCIPAL)).limiteUsado).toBeCloseTo(
      depois.limiteUsado + 10,
    )

    await desfazerPagamentoDaFatura(PRINCIPAL, mes)
    expect((await buscarFatura(PRINCIPAL, mes)).situacao).toBe('FECHADA')
    expect(await statusDoErro(desfazerPagamentoDaFatura(PRINCIPAL, mes))).toBe(
      404,
    )
  })

  it('as faturas do período entram nas contas e no calendário (#409)', async () => {
    const periodo = { de: '2026-11-01', ate: '2027-10-31' }
    const cartoes = await listarCartoes()
    const faturas = await listarFaturasDoPeriodo(periodo)
    const aPagar = cartoes.find((c) => c.faturaAPagar)!
    expect(faturas).toContainEqual(
      expect.objectContaining({
        cartaoId: aPagar.id,
        mes: aPagar.faturaAPagar!.mes,
        total: aPagar.faturaAPagar!.total,
      }),
    )
    const dias = faturas.map((f) => f.vencimento)
    expect(dias).toEqual([...dias].sort())

    const ics = calendarioDeExemplo(banco, new URLSearchParams(), '2026-11-18')
    expect(ics).toContain(`SUMMARY:Pagar fatura ${aPagar.apelido}\r\n`)
  })

  it('importar a fatura põe as compras no cartão, e o pagamento chega à parte (#410)', async () => {
    const [cartao] = (await listarCartoes()).filter((c) => c.faturaAPagar)
    const naFatura = { cartaoId: cartao.id, fatura: cartao.faturaAPagar!.mes }
    const { total } = await buscarFatura(naFatura.cartaoId, naFatura.fatura)
    const previa = await fazerPrevia(
      new File(['x'], 'fatura.csv'),
      undefined,
      naFatura,
    )
    expect(previa.deCartao).toBe(true)
    expect(previa.lancamentos.map((l) => l.situacao)).toEqual([
      'NOVO',
      'NOVO',
      'TALVEZ_JA_LANCADO',
      'PAGAMENTO_DA_FATURA',
    ])

    const solto = banco.transacoes.find(
      (t) => !t.cartao && t.categoria.tipo === 'DESPESA',
    )!
    const novas = previa.lancamentos.slice(0, 2).map((l) => ({
      valor: l.valor,
      data: l.data,
      descricao: l.descricao,
      categoriaId: l.categoriaSugerida.id,
      parcela: l.parcela,
      totalDeParcelas: l.totalDeParcelas,
    }))
    const resultado = await confirmarImportacao(
      [
        ...novas,
        {
          valor: solto.valor,
          data: solto.data,
          categoriaId: solto.categoria.id,
          lancamentoId: solto.id,
        },
      ],
      naFatura,
    )
    expect(resultado).toMatchObject({ salvos: 2, levadosParaOCartao: 1 })
    expect(
      (await buscarFatura(naFatura.cartaoId, naFatura.fatura)).total,
    ).toBeCloseTo(total + novas[0].valor + novas[1].valor + solto.valor)
  })
})
