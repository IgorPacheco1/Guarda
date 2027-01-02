import { http, HttpResponse, type HttpHandler } from 'msw'
import type {
  Cartao,
  CartaoEnviado,
  Compra,
  Fatura,
  FaturaDoPeriodo,
  CompraEditada,
  NovaCompra,
  Conta,
  ContaEnviada,
  ConfirmacaoDaImportacao,
  LinhaDaPrevia,
  MetaEnviada,
  MovimentoDaMeta,
  PerfilEditado,
  PreviaDaImportacao,
  Categoria,
  CategoriaEditada,
  Credenciais,
  NovaCategoria,
  NovaTransacao,
  PagamentoEnviado,
  Resumo,
  ResumoDaCategoria,
  Transacao,
  TransacaoEditada,
  Vencimento,
} from '../api/tipos.ts'
import {
  faturaDaCompra,
  fechamentoDaFatura,
  resumoDaFatura,
} from '../cartoes/ciclo.ts'
import { dividirEmParcelas } from '../cartoes/parcelas.ts'
import { validarCartao } from '../cartoes/validacao.ts'
import { APARENCIA_PADRAO } from '../categorias/aparencia.ts'
import {
  somarDias,
  somarMeses,
  totalDeVencimentos,
  ultimoVencimento,
  vencimentosDaRegra,
} from '../contas/vencimentos.ts'
import { lembretesDosCartoes } from '../contas/faturasNasContas.ts'
import {
  dataLocal,
  formatarData,
  hoje,
  mesAtual,
  mesVizinho,
  paraTextoDaApi,
  somarAnos,
} from '../formatacao/datas.ts'
import { resumoMensal } from '../offline/calculos.ts'
import { montarMeta } from '../metas/situacao.ts'
import { montarOrcamento } from '../planejar/montarOrcamento.ts'
import { pdfDeExemplo, zipDeExemplo } from './arquivosDeExemplo.ts'
import {
  criarBancoDeExemplo,
  type BancoDaDemonstracao,
  type CartaoDaDemonstracao,
  type MetaDaDemonstracao,
} from './banco.ts'

/**
 * A API da demonstração (#162): as mesmas rotas e respostas da API de verdade, mas respondidas
 * no próprio navegador pelo MSW, a partir do banco na memória (banco.ts). As regras que o app
 * mostra para a pessoa (nome repetido, categoria em uso, lançamento excluído) seguem as da API.
 *
 * O `*` no começo aceita qualquer endereço antes de /api/v1: o do GitHub Pages e o dos testes.
 */
const API = '*/api/v1'

/** Uma resposta de erro no formato da API (ProblemDetail, RFC 9457). */
function problema(
  status: number,
  titulo: string,
  detalhe: string,
  erros?: { campo: string; mensagem: string }[],
) {
  return HttpResponse.json(
    { status, title: titulo, detail: detalhe, ...(erros ? { erros } : {}) },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

const semConteudo = () => new HttpResponse(null, { status: 204 })

const naoEncontrada = () =>
  problema(
    404,
    'Transação não encontrada',
    'Não existe transação com o id informado.',
  )

const categoriaNaoEncontrada = () =>
  problema(
    404,
    'Categoria não encontrada',
    'Não existe categoria com o id informado.',
  )

const contaNaoEncontrada = () =>
  problema(404, 'Conta não encontrada', 'Conta não encontrada')

const cartaoNaoEncontrado = () =>
  problema(
    404,
    'Cartão não encontrado',
    'Não existe cartão com o id informado.',
  )

const metaNaoEncontrada = () =>
  problema(404, 'Meta não encontrada', 'Não existe meta com o id informado.')

const compraNaoEncontrada = () =>
  problema(
    404,
    'Compra não encontrada',
    'Não existe compra no cartão com o id informado.',
  )

const categoriaInvalida = () =>
  problema(400, 'Dados inválidos', 'Confira os campos.', [
    { campo: 'categoriaId', mensagem: 'Categoria não encontrada.' },
  ])

const mesmoNome = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), 'pt-BR', { sensitivity: 'base' }) === 0

const porNome = (a: Categoria, b: Categoria) =>
  a.nome.localeCompare(b.nome, 'pt-BR')

/** Lê um número da consulta; `undefined` se não veio. */
function numero(parametros: URLSearchParams, nome: string) {
  const texto = parametros.get(nome)
  return texto === null ? undefined : Number(texto)
}

export function respostasDaDemonstracao(
  banco: BancoDaDemonstracao = criarBancoDeExemplo(),
): HttpHandler[] {
  const categoria = (id: string) => banco.categorias.find((c) => c.id === id)
  const transacao = (id: string) => banco.transacoes.find((t) => t.id === id)
  const resumoDaCategoria = (c: Categoria) => ({
    id: c.id,
    nome: c.nome,
    tipo: c.tipo,
    icone: c.icone,
    cor: c.cor,
  })
  const cartao = (id: string) => banco.cartoes.find((c) => c.id === id)
  const meta = (id: string) => banco.metas.find((m) => m.id === id)
  const conta = (id: string) => banco.contas.find((c) => c.id === id)
  /** O pagamento do vencimento, se o lançamento dele ainda existe (apagar o lançamento libera). */
  const pagamentoDe = (contaId: string, vencimento: string) =>
    banco.pagamentos.find(
      (p) =>
        p.contaId === contaId &&
        p.vencimento === vencimento &&
        banco.transacoes.some((t) => t.id === p.transacaoId),
    )

  /** As regras da API que a tela pode encontrar: a categoria, as parcelas e o fim da mensal. */
  function recusaDaConta(enviada: ContaEnviada, id?: string) {
    if (!categoria(enviada.categoriaId)) return categoriaInvalida()
    const parcelada = enviada.repeticao === 'PARCELADA'
    const parcelas = enviada.parcelas
    if (
      parcelada &&
      (parcelas === undefined || parcelas < 2 || parcelas > 120)
    ) {
      return problema(400, 'Dados inválidos', 'Confira os campos.', [
        {
          campo: 'parcelas',
          mensagem: 'Informe em quantas vezes, de 2 a 120.',
        },
      ])
    }
    if (enviada.meses !== undefined) {
      // O fim não pode ficar antes de um vencimento já pago (#400).
      const fim = ultimoVencimento(enviada.primeiroVencimento, enviada.meses)
      const depoisDoFim = banco.pagamentos
        .filter((p) => p.contaId === id && pagamentoDe(p.contaId, p.vencimento))
        .map((p) => p.vencimento)
        .sort()
        .at(-1)
      if (depoisDoFim && depoisDoFim.slice(0, 7) > fim.slice(0, 7)) {
        return problema(400, 'Dados inválidos', 'Confira os campos.', [
          {
            campo: 'meses',
            mensagem: `O vencimento de ${formatarData(depoisDoFim)} já foi pago. A conta precisa ir pelo menos até ele.`,
          },
        ])
      }
    }
    return null
  }

  function montarConta(id: string, enviada: ContaEnviada): Conta {
    const parcelas =
      enviada.repeticao === 'PARCELADA' ? (enviada.parcelas ?? null) : null
    const meses =
      enviada.repeticao === 'MENSAL' ? (enviada.meses ?? null) : null
    const total = parcelas ?? meses
    return {
      id,
      descricao: enviada.descricao.trim(),
      valor: enviada.valor,
      primeiroVencimento: enviada.primeiroVencimento,
      repeticao: enviada.repeticao,
      parcelas,
      meses,
      ultimoVencimento:
        total === null
          ? null
          : ultimoVencimento(enviada.primeiroVencimento, total),
      categoria: resumoDaCategoria(categoria(enviada.categoriaId)!),
    }
  }

  const parcelasDaCompra = (compraId: string) =>
    banco.transacoes
      .filter((t) => t.cartao?.compraId === compraId)
      .sort((a, b) => a.cartao!.parcela - b.cartao!.parcela)

  /** Um lançamento por parcela, como a API (#404). A primeira usa o id da compra. */
  function gravarCompra(
    id: string,
    compra: CompraEditada,
    noCartao: CartaoDaDemonstracao,
    escolhida: Categoria,
  ) {
    const { primeira, outras } = dividirEmParcelas(
      Math.round(compra.valor * 100),
      compra.parcelas,
    )
    const fatura = compra.fatura ?? faturaDaCompra(noCartao, compra.data)
    for (let n = 0; n < compra.parcelas; n++) {
      const daParcela: Transacao = {
        id: n === 0 ? id : crypto.randomUUID(),
        valor: (n === 0 ? primeira : outras) / 100,
        data: somarMeses(compra.data, n),
        descricao: compra.descricao?.trim() || null,
        categoria: resumoDaCategoria(escolhida),
        cartao: {
          id: noCartao.id,
          apelido: noCartao.apelido,
          cor: noCartao.cor,
          compraId: id,
          parcela: n + 1,
          totalDeParcelas: compra.parcelas,
          fatura: mesVizinho(fatura, n),
        },
      }
      banco.transacoes.push(daParcela)
      banco.ordemDeCriacao.set(daParcela.id, banco.ordemDeCriacao.size)
    }
  }

  const exigirLogin = () =>
    banco.logado
      ? null
      : problema(401, 'Não autenticado', 'Entre na sua conta para continuar.')

  /** Transações do período (pontas incluídas). */
  function doPeriodo(parametros: URLSearchParams): Transacao[] {
    const de = parametros.get('de')
    const ate = parametros.get('ate')
    return banco.transacoes.filter(
      (t) => (!de || t.data >= de) && (!ate || t.data <= ate),
    )
  }

  /** Ordem da lista da API: data mais recente primeiro; no mesmo dia, a criada por último. */
  function maisRecentesPrimeiro(a: Transacao, b: Transacao) {
    if (a.data !== b.data) return a.data < b.data ? 1 : -1
    return (
      (banco.ordemDeCriacao.get(b.id) ?? 0) -
      (banco.ordemDeCriacao.get(a.id) ?? 0)
    )
  }

  return [
    // ---- Sessão: a demonstração já começa logada (USUARIO_DE_EXEMPLO) ----
    http.get(
      `${API}/eu`,
      () => exigirLogin() ?? HttpResponse.json(banco.usuario),
    ),
    http.get(`${API}/auth/csrf`, () =>
      HttpResponse.json({ token: 'demonstracao', cabecalho: 'X-XSRF-TOKEN' }),
    ),
    // Entrar e criar conta aceitam qualquer e-mail e senha: não há contas de verdade aqui.
    ...(['entrar', 'cadastro'] as const).map((rota) =>
      http.post(`${API}/auth/${rota}`, async ({ request }) => {
        const { email, nome } = (await request.json()) as Credenciais & {
          nome?: string
        }
        // O cadastro manda o nome (#193); o login, não, e o nome de antes fica.
        banco.usuario = {
          ...banco.usuario,
          email,
          nome: nome ?? banco.usuario.nome,
        }
        banco.logado = true
        // Como na API, o cadastro responde sem corpo (#364); o app entra em seguida.
        return rota === 'cadastro'
          ? semConteudo()
          : HttpResponse.json(banco.usuario)
      }),
    ),
    // Aqui não sai e-mail nenhum: nada para confirmar nem recuperar.
    http.post(`${API}/auth/confirmar-email`, () => semConteudo()),
    http.post(`${API}/auth/reenviar-confirmacao`, () => semConteudo()),
    http.get(`${API}/auth/verificacao`, () =>
      HttpResponse.json({ chaveDoSite: null }),
    ),
    http.post(`${API}/auth/esqueci-a-senha`, () => semConteudo()),
    http.post(`${API}/auth/nova-senha`, () => semConteudo()),
    http.post(`${API}/auth/sair`, () => {
      banco.logado = false
      return semConteudo()
    }),
    http.put(`${API}/eu/senha`, () => exigirLogin() ?? semConteudo()),
    // Estatísticas do perfil (#194). Na demonstração não há a hora em que cada lançamento foi
    // registrado, então a sequência usa a data do lançamento.
    http.get(`${API}/eu/estatisticas`, () => {
      const naoLogado = exigirLogin()
      if (naoLogado) return naoLogado
      const dias = new Set(banco.transacoes.map((t) => t.data))
      const dia = dataLocal(hoje())
      if (!dias.has(paraTextoDaApi(dia))) dia.setDate(dia.getDate() - 1)
      let sequenciaDeDias = 0
      while (dias.has(paraTextoDaApi(dia))) {
        sequenciaDeDias++
        dia.setDate(dia.getDate() - 1)
      }
      return HttpResponse.json({
        desde: [...dias].sort()[0] ?? hoje(),
        sequenciaDeDias,
        totalDeLancamentos: banco.transacoes.length,
        totalDeCategorias: new Set(banco.transacoes.map((t) => t.categoria.id))
          .size,
      })
    }),
    // Exportar (#269): um .zip de exemplo, sempre o mesmo (arquivosDeExemplo.ts).
    http.get(`${API}/eu/exportacao`, () => {
      const naoLogado = exigirLogin()
      if (naoLogado) return naoLogado
      return new HttpResponse(zipDeExemplo(), {
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition':
            'attachment; filename="guarda-dados-demonstracao.zip"',
        },
      })
    }),
    // PDF do mês (#271): um PDF de exemplo, sempre o mesmo (arquivosDeExemplo.ts).
    http.get(`${API}/relatorios/mes`, ({ request }) => {
      const naoLogado = exigirLogin()
      if (naoLogado) return naoLogado
      const mes = new URL(request.url).searchParams.get('mes') ?? 'mes'
      return new HttpResponse(pdfDeExemplo(), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="guarda-${mes}.pdf"`,
        },
      })
    }),
    // Prévia da importação (#277): um extrato de exemplo, qualquer que seja o arquivo. Na
    // demonstração não há servidor para ler o extrato de verdade.
    http.post(`${API}/importacoes/previa`, async ({ request }) => {
      const naoLogado = exigirLogin()
      if (naoLogado) return naoLogado
      // O arquivo não é lido, só os campos: com um cartão escolhido, a prévia é a de uma fatura (#410).
      const corpo = await request.text()
      const campo = (nome: string) =>
        corpo.split(`name="${nome}"\r\n\r\n`)[1]?.split('\r\n')[0] ?? ''
      const noCartao = cartao(campo('cartaoId'))
      return HttpResponse.json(
        noCartao
          ? previaDaFaturaDeExemplo(banco, noCartao, campo('fatura'))
          : previaDeExemplo(banco),
      )
    }),
    // Confirmar a importação (#278): salva tudo ou nada, como a API. Um lançamento já importado
    // (mesmo idExterno) é ignorado sem erro.
    http.post(`${API}/importacoes`, async ({ request }) => {
      const naoLogado = exigirLogin()
      if (naoLogado) return naoLogado
      const { lancamentos, cartaoId, fatura } =
        (await request.json()) as ConfirmacaoDaImportacao
      const noCartao = cartaoId ? cartao(cartaoId) : undefined
      if (cartaoId && !noCartao) return cartaoNaoEncontrado()
      if (lancamentos.some((l) => !categoria(l.categoriaId))) {
        return categoriaInvalida()
      }
      const resultado = {
        salvos: 0,
        ignorados: 0,
        levadosParaOCartao: 0,
        receitas: 0,
        despesas: 0,
      }
      for (const lancamento of lancamentos) {
        if (
          lancamento.idExterno &&
          banco.importados.has(lancamento.idExterno)
        ) {
          resultado.ignorados++
          continue
        }
        if (lancamento.idExterno) banco.importados.add(lancamento.idExterno)
        const escolhida = categoria(lancamento.categoriaId)!
        const doCartao = (compraId: string) =>
          noCartao && {
            id: noCartao.id,
            apelido: noCartao.apelido,
            cor: noCartao.cor,
            compraId,
            parcela: lancamento.parcela ?? 1,
            totalDeParcelas: lancamento.totalDeParcelas ?? 1,
            fatura: fatura!,
          }
        const existente = banco.transacoes.find(
          (t) => t.id === lancamento.lancamentoId,
        )
        if (existente) {
          existente.categoria = resumoDaCategoria(escolhida)
          existente.cartao = doCartao(existente.id) ?? null
          resultado.levadosParaOCartao++
          continue
        }
        const id = crypto.randomUUID()
        banco.transacoes.push({
          id,
          cartao: doCartao(id) ?? null,
          valor: lancamento.valor,
          data: lancamento.data,
          descricao: lancamento.descricao?.trim() || null,
          categoria: resumoDaCategoria(escolhida),
        })
        banco.ordemDeCriacao.set(id, banco.ordemDeCriacao.size)
        resultado.salvos++
        if (escolhida.tipo === 'RECEITA') resultado.receitas += lancamento.valor
        else resultado.despesas += lancamento.valor
      }
      resultado.receitas = Math.round(resultado.receitas * 100) / 100
      resultado.despesas = Math.round(resultado.despesas * 100) / 100
      return HttpResponse.json(resultado, { status: 201 })
    }),
    // Perfil (#193): muda nome e/ou avatar; o que não vier fica como está.
    http.patch(`${API}/eu/perfil`, async ({ request }) => {
      const naoLogado = exigirLogin()
      if (naoLogado) return naoLogado
      const { nome, avatar } = (await request.json()) as PerfilEditado
      banco.usuario = {
        ...banco.usuario,
        nome: nome?.trim() ?? banco.usuario.nome,
        avatar: avatar ?? banco.usuario.avatar,
      }
      return HttpResponse.json(banco.usuario)
    }),
    // Excluir a conta sai e põe os dados de exemplo de volta, para a próxima pessoa que entrar.
    http.delete(`${API}/eu`, () => {
      Object.assign(banco, criarBancoDeExemplo(), { logado: false })
      return semConteudo()
    }),

    // ---- Categorias ----
    http.get(`${API}/categorias`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      const tipo = parametros.get('tipo')
      const lista = banco.categorias.filter((c) => !tipo || c.tipo === tipo)
      if (parametros.get('ordem') === 'USO') {
        // As mais usadas nos últimos 90 dias primeiro (#97); empate, ordem alfabética.
        const inicio = new Date()
        inicio.setDate(inicio.getDate() - 90)
        const desde = paraTextoDaApi(inicio)
        const usos = (c: Categoria) =>
          banco.transacoes.filter(
            (t) => t.categoria.id === c.id && t.data >= desde,
          ).length
        return HttpResponse.json(
          [...lista].sort((a, b) => usos(b) - usos(a) || porNome(a, b)),
        )
      }
      return HttpResponse.json(
        [...lista].sort(
          (a, b) => a.tipo.localeCompare(b.tipo) || porNome(a, b),
        ),
      )
    }),
    http.get(`${API}/categorias/:id`, ({ params }) => {
      const encontrada = categoria(String(params.id))
      return encontrada
        ? HttpResponse.json(encontrada)
        : categoriaNaoEncontrada()
    }),
    http.post(`${API}/categorias`, async ({ request }) => {
      const nova = (await request.json()) as NovaCategoria
      if (banco.categorias.some((c) => mesmoNome(c.nome, nova.nome))) {
        return nomeRepetido(nova.nome)
      }
      const criada: Categoria = {
        id: crypto.randomUUID(),
        nome: nova.nome.trim(),
        tipo: nova.tipo,
        sistema: false,
        // Como na API (#185): sem escolher, a categoria nasce com a aparência padrão.
        icone: nova.icone ?? APARENCIA_PADRAO.icone,
        cor: nova.cor ?? APARENCIA_PADRAO.cor,
      }
      banco.categorias.push(criada)
      return HttpResponse.json(criada, { status: 201 })
    }),
    http.put(`${API}/categorias/:id`, async ({ request, params }) => {
      const existente = categoria(String(params.id))
      if (!existente) return categoriaNaoEncontrada()
      if (existente.sistema) return categoriaDoSistema()
      const { nome, icone, cor } = (await request.json()) as CategoriaEditada
      if (
        banco.categorias.some(
          (c) => c.id !== existente.id && mesmoNome(c.nome, nome),
        )
      ) {
        return nomeRepetido(nome)
      }
      existente.nome = nome.trim()
      // O que não vier fica como está, como na API (#185).
      existente.icone = icone ?? existente.icone
      existente.cor = cor ?? existente.cor
      // Os lançamentos mostram o nome novo, como na API (eles guardam só o id da categoria).
      banco.transacoes = banco.transacoes.map((t) =>
        t.categoria.id === existente.id
          ? { ...t, categoria: resumoDaCategoria(existente) }
          : t,
      )
      banco.contas = banco.contas.map((c) =>
        c.categoria.id === existente.id
          ? { ...c, categoria: resumoDaCategoria(existente) }
          : c,
      )
      return HttpResponse.json(existente)
    }),
    http.delete(`${API}/categorias/:id`, ({ params }) => {
      const existente = categoria(String(params.id))
      if (!existente) return categoriaNaoEncontrada()
      if (existente.sistema) return categoriaDoSistema()
      if (
        banco.transacoes.some((t) => t.categoria.id === existente.id) ||
        banco.contas.some((c) => c.categoria.id === existente.id)
      ) {
        return problema(
          409,
          'Categoria em uso',
          'A categoria tem lançamentos ou contas e não pode ser excluída.',
        )
      }
      banco.categorias = banco.categorias.filter((c) => c !== existente)
      return semConteudo()
    }),

    // ---- Transações ----
    http.get(`${API}/transacoes`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      const categoriaId = parametros.get('categoriaId')
      const tipo = parametros.get('tipo')
      const descricao = parametros.get('descricao')?.toLowerCase()
      const minimo = numero(parametros, 'valorMinimo')
      const maximo = numero(parametros, 'valorMaximo')
      const cartaoId = parametros.get('cartaoId')
      const pagina = numero(parametros, 'pagina') ?? 1
      const tamanho = numero(parametros, 'tamanho') ?? 20

      const filtradas = doPeriodo(parametros)
        .filter(
          (t) =>
            (!categoriaId || t.categoria.id === categoriaId) &&
            (!tipo || t.categoria.tipo === tipo) &&
            (!descricao ||
              (t.descricao ?? '').toLowerCase().includes(descricao)) &&
            (minimo === undefined || t.valor >= minimo) &&
            (maximo === undefined || t.valor <= maximo) &&
            (!cartaoId || t.cartao?.id === cartaoId),
        )
        .sort(maisRecentesPrimeiro)
      const inicio = (pagina - 1) * tamanho
      return HttpResponse.json({
        itens: filtradas.slice(inicio, inicio + tamanho),
        pagina,
        tamanho,
        temMais: filtradas.length > inicio + tamanho,
      })
    }),
    http.get(`${API}/transacoes/:id`, ({ params }) => {
      const encontrada = transacao(String(params.id))
      return encontrada ? HttpResponse.json(encontrada) : naoEncontrada()
    }),
    http.post(`${API}/transacoes`, async ({ request }) => {
      const nova = (await request.json()) as NovaTransacao
      const id = nova.id ?? crypto.randomUUID()
      if (banco.excluidas.has(id)) {
        return problema(
          410,
          'Transação excluída',
          'Este lançamento foi excluído e não pode ser enviado de novo.',
        )
      }
      // Mesmo id de novo (reenvio): devolve a que já existe, sem duplicar (#19).
      const existente = transacao(id)
      if (existente) return HttpResponse.json(existente)
      const escolhida = categoria(nova.categoriaId)
      if (!escolhida) return categoriaInvalida()
      const criada: Transacao = {
        id,
        valor: nova.valor,
        data: nova.data,
        descricao: nova.descricao?.trim() || null,
        categoria: resumoDaCategoria(escolhida),
      }
      banco.transacoes.push(criada)
      banco.ordemDeCriacao.set(id, banco.ordemDeCriacao.size)
      return HttpResponse.json(criada, { status: 201 })
    }),
    http.put(`${API}/transacoes/:id`, async ({ request, params }) => {
      const existente = transacao(String(params.id))
      if (!existente) return naoEncontrada()
      const editada = (await request.json()) as TransacaoEditada
      const escolhida = categoria(editada.categoriaId)
      if (!escolhida) return categoriaInvalida()
      Object.assign(existente, {
        valor: editada.valor,
        data: editada.data,
        descricao: editada.descricao?.trim() || null,
        categoria: resumoDaCategoria(escolhida),
      })
      return HttpResponse.json(existente)
    }),
    http.delete(`${API}/transacoes/:id`, ({ params }) => {
      const existente = transacao(String(params.id))
      if (!existente) return naoEncontrada()
      banco.transacoes = banco.transacoes.filter((t) => t !== existente)
      banco.excluidas.add(existente.id)
      return semConteudo()
    }),

    // ---- Contas a pagar e a receber (#305) ----
    // "vencimentos" vem antes de ":id", senão a rota do id responderia por ela.
    http.get(`${API}/contas/vencimentos`, ({ request }) => {
      const exigido = exigirLogin()
      if (exigido) return exigido
      const parametros = new URL(request.url).searchParams
      const de = parametros.get('de') ?? ''
      const ate = parametros.get('ate') ?? ''
      return HttpResponse.json(vencimentosDoPeriodo(banco, de, ate, hoje()))
    }),
    // O .ics das contas (#310): um calendário de exemplo, com o próximo vencimento de cada conta.
    http.get(`${API}/contas/calendario.ics`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      return new HttpResponse(calendarioDeExemplo(banco, parametros, hoje()), {
        headers: {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'attachment; filename="guarda-contas.ics"',
        },
      })
    }),
    http.get(`${API}/contas`, () =>
      HttpResponse.json(
        [...banco.contas].sort((a, b) =>
          a.descricao.localeCompare(b.descricao, 'pt-BR'),
        ),
      ),
    ),
    http.get(`${API}/contas/:id`, ({ params }) => {
      const encontrada = conta(String(params.id))
      return encontrada ? HttpResponse.json(encontrada) : contaNaoEncontrada()
    }),
    http.post(`${API}/contas`, async ({ request }) => {
      const enviada = (await request.json()) as ContaEnviada
      const recusa = recusaDaConta(enviada)
      if (recusa) return recusa
      const criada = montarConta(crypto.randomUUID(), enviada)
      banco.contas.push(criada)
      return HttpResponse.json(criada, { status: 201 })
    }),
    http.put(`${API}/contas/:id`, async ({ request, params }) => {
      const existente = conta(String(params.id))
      if (!existente) return contaNaoEncontrada()
      const enviada = (await request.json()) as ContaEnviada
      const recusa = recusaDaConta(enviada, existente.id)
      if (recusa) return recusa
      const editada = montarConta(existente.id, enviada)
      banco.contas = banco.contas.map((c) => (c === existente ? editada : c))
      return HttpResponse.json(editada)
    }),
    // Pagar cria o lançamento no Mês de exemplo, como a API (#303, #307).
    http.post(`${API}/contas/:id/pagamentos`, async ({ request, params }) => {
      const existente = conta(String(params.id))
      if (!existente) return contaNaoEncontrada()
      const pedido = (await request.json()) as PagamentoEnviado
      if (
        vencimentosDaRegra(existente, pedido.vencimento, pedido.vencimento)
          .length === 0
      ) {
        return problema(400, 'Dados inválidos', 'Confira os campos.', [
          {
            campo: 'vencimento',
            mensagem: 'Esta data não é um vencimento da conta.',
          },
        ])
      }
      if (pagamentoDe(existente.id, pedido.vencimento)) {
        return problema(
          409,
          'Vencimento já pago',
          'Este vencimento já foi pago ou recebido. Desfaça o pagamento para lançar de novo.',
        )
      }
      const criada: Transacao = {
        id: crypto.randomUUID(),
        valor: pedido.valor,
        data: pedido.data,
        descricao: existente.descricao,
        categoria: existente.categoria,
      }
      banco.transacoes.push(criada)
      banco.ordemDeCriacao.set(criada.id, banco.ordemDeCriacao.size)
      banco.pagamentos.push({
        contaId: existente.id,
        vencimento: pedido.vencimento,
        transacaoId: criada.id,
      })
      return HttpResponse.json(criada, { status: 201 })
    }),
    http.delete(`${API}/contas/:id/pagamentos/:vencimento`, ({ params }) => {
      const existente = conta(String(params.id))
      if (!existente) return contaNaoEncontrada()
      const pago = pagamentoDe(existente.id, String(params.vencimento))
      if (!pago) {
        return problema(
          404,
          'Pagamento não encontrado',
          'Este vencimento não tem pagamento para desfazer.',
        )
      }
      // Como a exclusão pela tela do lançamento: o id fica como excluído.
      banco.pagamentos = banco.pagamentos.filter((p) => p !== pago)
      banco.transacoes = banco.transacoes.filter(
        (t) => t.id !== pago.transacaoId,
      )
      banco.excluidas.add(pago.transacaoId)
      return semConteudo()
    }),
    http.delete(`${API}/contas/:id`, ({ params }) => {
      const existente = conta(String(params.id))
      if (!existente) return contaNaoEncontrada()
      // Os lançamentos que a conta gerou ficam; só os pagamentos dela somem.
      banco.contas = banco.contas.filter((c) => c !== existente)
      banco.pagamentos = banco.pagamentos.filter(
        (p) => p.contaId !== existente.id,
      )
      return semConteudo()
    }),

    // ---- Compras no cartão (#407) ----
    // "compras" vem antes de ":id", senão a rota do cartão responderia por ela.
    http.post(`${API}/cartoes/:id/compras`, async ({ request, params }) => {
      const noCartao = cartao(String(params.id))
      if (!noCartao) return cartaoNaoEncontrado()
      const nova = (await request.json()) as NovaCompra
      const id = nova.id ?? crypto.randomUUID()
      const existente = parcelasDaCompra(id)
      if (existente.length > 0) return HttpResponse.json(compraDe(existente))
      const escolhida = categoria(nova.categoriaId)
      if (!escolhida) return categoriaInvalida()
      gravarCompra(id, { ...nova, cartaoId: noCartao.id }, noCartao, escolhida)
      return HttpResponse.json(compraDe(parcelasDaCompra(id)), { status: 201 })
    }),
    http.get(`${API}/cartoes/compras/:id`, ({ params }) => {
      const existentes = parcelasDaCompra(String(params.id))
      return existentes.length > 0
        ? HttpResponse.json(compraDe(existentes))
        : compraNaoEncontrada()
    }),
    // Mais simples que a API: sempre divide de novo, mesmo se só a categoria mudou.
    http.put(`${API}/cartoes/compras/:id`, async ({ request, params }) => {
      const id = String(params.id)
      if (parcelasDaCompra(id).length === 0) return compraNaoEncontrada()
      const editada = (await request.json()) as CompraEditada
      const noCartao = cartao(editada.cartaoId)
      if (!noCartao) return cartaoNaoEncontrado()
      const escolhida = categoria(editada.categoriaId)
      if (!escolhida) return categoriaInvalida()
      banco.transacoes = banco.transacoes.filter(
        (t) => t.cartao?.compraId !== id,
      )
      gravarCompra(id, editada, noCartao, escolhida)
      return HttpResponse.json(compraDe(parcelasDaCompra(id)))
    }),
    http.delete(`${API}/cartoes/compras/:id`, ({ params }) => {
      const existentes = parcelasDaCompra(String(params.id))
      if (existentes.length === 0) return compraNaoEncontrada()
      banco.transacoes = banco.transacoes.filter((t) => !existentes.includes(t))
      existentes.forEach((t) => banco.excluidas.add(t.id))
      return semConteudo()
    }),

    // As faturas entre as contas (#409). "faturas" vem antes de ":id".
    http.get(`${API}/cartoes/faturas`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      const de = parametros.get('de') ?? ''
      const ate = parametros.get('ate') ?? ''
      return HttpResponse.json(faturasDoPeriodo(banco, de, ate, hoje()))
    }),
    // ---- Faturas (#408) ----
    http.get(`${API}/cartoes/:id/faturas/:mes`, ({ params }) => {
      const existente = cartao(String(params.id))
      return existente
        ? HttpResponse.json(
            faturaDe(banco, existente, String(params.mes), hoje()),
          )
        : cartaoNaoEncontrado()
    }),
    http.put(
      `${API}/cartoes/:id/faturas/:mes/pagamento`,
      async ({ request, params }) => {
        const existente = cartao(String(params.id))
        if (!existente) return cartaoNaoEncontrado()
        const mes = String(params.mes)
        const { pagaEm } = (await request.json()) as { pagaEm: string }
        const { total } = faturaDe(banco, existente, mes, hoje())
        banco.faturasPagas.set(`${existente.id} ${mes}`, { pagaEm, total })
        return HttpResponse.json(faturaDe(banco, existente, mes, hoje()))
      },
    ),
    http.delete(`${API}/cartoes/:id/faturas/:mes/pagamento`, ({ params }) => {
      const chave = `${String(params.id)} ${String(params.mes)}`
      return banco.faturasPagas.delete(chave)
        ? semConteudo()
        : problema(
            404,
            'Fatura não paga',
            'Esta fatura não está marcada como paga.',
          )
    }),

    // ---- Cartões de crédito (#406) ----
    http.get(`${API}/cartoes`, () => {
      const naoLogado = exigirLogin()
      if (naoLogado) return naoLogado
      return HttpResponse.json(
        [...banco.cartoes]
          .sort(
            (a, b) =>
              Number(a.arquivado) - Number(b.arquivado) ||
              a.apelido.localeCompare(b.apelido, 'pt-BR'),
          )
          .map((c) => cartaoComFaturas(banco, c, hoje())),
      )
    }),
    http.get(`${API}/cartoes/:id`, ({ params }) => {
      const existente = cartao(String(params.id))
      return existente
        ? HttpResponse.json(cartaoComFaturas(banco, existente, hoje()))
        : cartaoNaoEncontrado()
    }),
    http.post(`${API}/cartoes`, async ({ request }) => {
      const enviado = (await request.json()) as CartaoEnviado
      const recusa = recusaDoCartao(enviado)
      if (recusa) return recusa
      const criado = montarCartao(crypto.randomUUID(), enviado, false)
      banco.cartoes.push(criado)
      return HttpResponse.json(cartaoComFaturas(banco, criado, hoje()), {
        status: 201,
      })
    }),
    http.put(`${API}/cartoes/:id`, async ({ request, params }) => {
      const existente = cartao(String(params.id))
      if (!existente) return cartaoNaoEncontrado()
      const enviado = (await request.json()) as CartaoEnviado
      const recusa = recusaDoCartao(enviado)
      if (recusa) return recusa
      // A fatura de cada compra fica como estava, como na API.
      Object.assign(
        existente,
        montarCartao(existente.id, enviado, existente.arquivado),
      )
      // Os lançamentos mostram o apelido e a cor novos.
      for (const { cartao: compra } of banco.transacoes) {
        if (compra?.id === existente.id) {
          compra.apelido = existente.apelido
          compra.cor = existente.cor
        }
      }
      return HttpResponse.json(cartaoComFaturas(banco, existente, hoje()))
    }),
    http.put(`${API}/cartoes/:id/arquivado`, async ({ request, params }) => {
      const existente = cartao(String(params.id))
      if (!existente) return cartaoNaoEncontrado()
      const { arquivado } = (await request.json()) as { arquivado: boolean }
      existente.arquivado = arquivado
      return HttpResponse.json(cartaoComFaturas(banco, existente, hoje()))
    }),
    http.delete(`${API}/cartoes/:id`, ({ params }) => {
      const existente = cartao(String(params.id))
      if (!existente) return cartaoNaoEncontrado()
      if (cartaoComFaturas(banco, existente, hoje()).temCompras) {
        return problema(
          409,
          'Cartão com compras',
          'Este cartão tem compras e não pode ser excluído. Arquive: ele some das escolhas, e as compras continuam no histórico.',
        )
      }
      banco.cartoes = banco.cartoes.filter((c) => c !== existente)
      return semConteudo()
    }),

    // ---- Saldo e resumo do período ----
    http.get(`${API}/saldo`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      const doTipo = (tipo: Categoria['tipo']) =>
        somar(doPeriodo(parametros).filter((t) => t.categoria.tipo === tipo))
      const receitas = doTipo('RECEITA')
      const despesas = doTipo('DESPESA')
      return HttpResponse.json({
        de: parametros.get('de'),
        ate: parametros.get('ate'),
        receitas,
        despesas,
        saldo: centavos(receitas - despesas),
      })
    }),
    http.get(`${API}/resumo`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      const periodo = doPeriodo(parametros)
      const resposta: Resumo = {
        de: parametros.get('de') ?? '',
        ate: parametros.get('ate') ?? '',
        receitas: resumoDoTipo(
          periodo.filter((t) => t.categoria.tipo === 'RECEITA'),
        ),
        despesas: resumoDoTipo(
          periodo.filter((t) => t.categoria.tipo === 'DESPESA'),
        ),
      }
      return HttpResponse.json(resposta)
    }),

    // Gasto por dia (#189): as despesas de cada dia do período, com zero nos dias sem gasto.
    http.get(`${API}/resumo/diario`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      const de = parametros.get('de') ?? ''
      const ate = parametros.get('ate') ?? ''
      const despesas = doPeriodo(parametros).filter(
        (t) => t.categoria.tipo === 'DESPESA',
      )
      const dias = []
      for (
        let dia = dataLocal(de);
        paraTextoDaApi(dia) <= ate;
        dia.setDate(dia.getDate() + 1)
      ) {
        const data = paraTextoDaApi(dia)
        dias.push({
          data,
          total: somar(despesas.filter((t) => t.data === data)),
        })
      }
      return HttpResponse.json({ de, ate, total: somar(despesas), dias })
    }),

    // Totais de cada mês (#398). Sem `de`, começa no mês do primeiro lançamento.
    http.get(`${API}/resumo/mensal`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      const ate = parametros.get('ate') ?? ''
      const primeira = banco.transacoes
        .map((t) => t.data)
        .filter((data) => data <= ate)
        .sort()[0]
      const de = parametros.get('de') ?? `${(primeira ?? ate).slice(0, 7)}-01`
      return HttpResponse.json(resumoMensal(banco.transacoes, { de, ate }))
    }),

    // ---- Orçamento (#440) ----
    http.get(`${API}/orcamento/:mes`, ({ params }) =>
      HttpResponse.json(orcamentoDoMes(banco, String(params.mes))),
    ),
    http.put(
      `${API}/orcamento/:mes/categorias/:id`,
      async ({ request, params }) => {
        const mes = String(params.mes)
        const escolhida = categoria(String(params.id))
        if (!escolhida) return categoriaNaoEncontrada()
        const { valor } = (await request.json()) as { valor: number }
        definirLimite(banco, escolhida.id, mes, valor)
        return HttpResponse.json(orcamentoDoMes(banco, mes))
      },
    ),
    http.delete(`${API}/orcamento/:mes/categorias/:id`, ({ params }) => {
      definirLimite(banco, String(params.id), String(params.mes), null)
      return semConteudo()
    }),

    // ---- Metas (#444) ----
    http.get(`${API}/metas`, () =>
      HttpResponse.json(
        [...banco.metas]
          .sort((a, b) => Number(a.arquivada) - Number(b.arquivada))
          .map((m) => metaComTotal(banco, m)),
      ),
    ),
    http.get(`${API}/metas/guardado`, ({ request }) => {
      const periodo = new URL(request.url).searchParams
      const de = periodo.get('de') ?? ''
      const ate = periodo.get('ate') ?? ''
      return HttpResponse.json({
        de,
        ate,
        guardado: totalGuardado(
          banco.movimentos.filter((m) => m.data >= de && m.data <= ate),
        ),
        temMetas: banco.metas.length > 0,
      })
    }),
    http.get(`${API}/metas/:id`, ({ params }) => {
      const encontrada = meta(String(params.id))
      return encontrada
        ? HttpResponse.json(metaComTotal(banco, encontrada))
        : metaNaoEncontrada()
    }),
    http.post(`${API}/metas`, async ({ request }) => {
      const criada = {
        ...dadosDaMeta((await request.json()) as MetaEnviada),
        id: crypto.randomUUID(),
        arquivada: false,
      }
      banco.metas.push(criada)
      return HttpResponse.json(metaComTotal(banco, criada), { status: 201 })
    }),
    http.put(`${API}/metas/:id`, async ({ request, params }) => {
      const existente = meta(String(params.id))
      if (!existente) return metaNaoEncontrada()
      Object.assign(
        existente,
        dadosDaMeta((await request.json()) as MetaEnviada),
      )
      return HttpResponse.json(metaComTotal(banco, existente))
    }),
    http.put(`${API}/metas/:id/arquivada`, async ({ request, params }) => {
      const existente = meta(String(params.id))
      if (!existente) return metaNaoEncontrada()
      const { arquivada } = (await request.json()) as { arquivada: boolean }
      existente.arquivada = arquivada
      return HttpResponse.json(metaComTotal(banco, existente))
    }),
    http.delete(`${API}/metas/:id`, ({ params }) => {
      const existente = meta(String(params.id))
      if (!existente) return metaNaoEncontrada()
      banco.metas = banco.metas.filter((m) => m !== existente)
      banco.movimentos = banco.movimentos.filter(
        (m) => m.metaId !== existente.id,
      )
      return semConteudo()
    }),
    http.post(`${API}/metas/:id/movimentos`, async ({ request, params }) => {
      const existente = meta(String(params.id))
      if (!existente) return metaNaoEncontrada()
      const novo = (await request.json()) as MovimentoDaMeta
      if (banco.movimentos.some((m) => m.id === novo.id)) {
        return HttpResponse.json(metaComTotal(banco, existente))
      }
      const { guardado } = metaComTotal(banco, existente)
      if (novo.tipo === 'RETIRAR' && novo.valor > guardado) {
        return problema(400, 'Dados inválidos', 'Confira os campos.', [
          {
            campo: 'valor',
            mensagem: 'Só dá para retirar o que está guardado nesta meta.',
          },
        ])
      }
      banco.movimentos.push({ ...novo, metaId: existente.id })
      return HttpResponse.json(metaComTotal(banco, existente), { status: 201 })
    }),
    http.delete(`${API}/metas/:id/movimentos/:movimentoId`, ({ params }) => {
      const restantes = banco.movimentos.filter(
        (m) => m.id !== params.movimentoId,
      )
      if (totalGuardado(restantes.filter((m) => m.metaId === params.id)) < 0) {
        return problema(
          409,
          'Dinheiro já retirado',
          'Não dá para desfazer: uma parte deste valor já foi retirada da meta. Desfaça a retirada primeiro.',
        )
      }
      banco.movimentos = restantes
      return semConteudo()
    }),
    http.get(`${API}/metas/:id/movimentos`, ({ params }) => {
      if (!meta(String(params.id))) return metaNaoEncontrada()
      // No mesmo dia, o gravado por último primeiro, como na API.
      const movimentos = banco.movimentos
        .filter((m) => m.metaId === params.id)
        .reverse()
        .sort((a, b) => b.data.localeCompare(a.data))
        .map(({ id, tipo, valor, data }) => ({ id, tipo, valor, data }))
      return HttpResponse.json(movimentos)
    }),

    // Qualquer outro pedido para a API para aqui, e nunca segue para a internet.
    http.all(`${API}/*`, () =>
      problema(
        501,
        'Indisponível na demonstração',
        'Esta parte do app não funciona na demonstração.',
      ),
    ),
  ]
}

function nomeRepetido(nome: string) {
  return problema(
    409,
    'Nome de categoria já existe',
    `Já existe uma categoria chamada "${nome.trim()}".`,
  )
}

function recusaDoCartao(enviado: CartaoEnviado) {
  const erros = Object.entries(
    validarCartao({
      apelido: enviado.apelido,
      diaFechamento: String(enviado.diaFechamento),
      diaVencimento: String(enviado.diaVencimento),
    }),
  ).map(([campo, mensagem]) => ({ campo, mensagem }))
  return erros.length > 0
    ? problema(400, 'Dados inválidos', 'Confira os campos.', erros)
    : null
}

function montarCartao(
  id: string,
  enviado: CartaoEnviado,
  arquivado: boolean,
): CartaoDaDemonstracao {
  return {
    ...enviado,
    id,
    apelido: enviado.apelido.trim(),
    limite: enviado.limite ?? null,
    arquivado,
  }
}

/** Uma compra como a API devolve (#404), a partir dos lançamentos das parcelas. */
function compraDe(parcelas: Transacao[]): Compra {
  const [base] = parcelas
  const compra = base.cartao!
  return {
    id: compra.compraId,
    cartaoId: compra.id,
    valor: somar(parcelas),
    data: somarMeses(base.data, 1 - compra.parcela),
    descricao: base.descricao,
    categoria: base.categoria,
    totalDeParcelas: compra.totalDeParcelas,
    fatura: mesVizinho(compra.fatura, 1 - compra.parcela),
    parcelas: parcelas.map((t) => ({
      lancamentoId: t.id,
      numero: t.cartao!.parcela,
      valor: t.valor,
      data: t.data,
      fatura: t.cartao!.fatura,
    })),
  }
}

/** Um cartão como a API devolve (#405): com a fatura a pagar, a aberta e o limite usado. */
export function cartaoComFaturas(
  banco: BancoDaDemonstracao,
  cartao: CartaoDaDemonstracao,
  hojeNaDemonstracao: string,
): Cartao {
  const totais = new Map<string, number>()
  for (const transacao of banco.transacoes) {
    const compra = transacao.cartao
    if (compra?.id !== cartao.id) continue
    const valor =
      transacao.categoria.tipo === 'DESPESA'
        ? transacao.valor
        : -transacao.valor
    totais.set(
      compra.fatura,
      centavos((totais.get(compra.fatura) ?? 0) + valor),
    )
  }
  const paga = (mes: string) => banco.faturasPagas.has(`${cartao.id} ${mes}`)
  const pago = (mes: string) =>
    banco.faturasPagas.get(`${cartao.id} ${mes}`)?.total
  const resumo = (mes: string) =>
    resumoDaFatura(
      cartao,
      mes,
      hojeNaDemonstracao,
      totais.get(mes) ?? 0,
      paga(mes),
    )
  const aberta = faturaDaCompra(cartao, hojeNaDemonstracao)
  const naoPagas = [...totais].filter(([mes]) => !paga(mes))
  const aPagar = naoPagas
    .filter(([mes, total]) => mes < aberta && total > 0)
    .map(([mes]) => mes)
    .sort()[0]
  return {
    ...cartao,
    temCompras: totais.size > 0,
    limiteUsado: Math.max(
      centavos(
        // Numa paga, só o que entrou depois do pagamento ainda ocupa o limite.
        [...totais].reduce((soma, [mes, total]) => {
          const jaPago = pago(mes)
          return (
            soma + (jaPago === undefined ? total : Math.max(total - jaPago, 0))
          )
        }, 0),
      ),
      0,
    ),
    faturaAPagar: aPagar ? resumo(aPagar) : null,
    faturaAberta: resumo(aberta),
  }
}

/** Uma fatura como a API devolve (#405), com as compras e o pagamento. */
function faturaDe(
  banco: BancoDaDemonstracao,
  cartao: CartaoDaDemonstracao,
  mes: string,
  hojeNaDemonstracao: string,
): Fatura {
  const compras = banco.transacoes
    .filter((t) => t.cartao?.id === cartao.id && t.cartao.fatura === mes)
    .sort((a, b) => b.data.localeCompare(a.data))
  const total = centavos(
    compras.reduce(
      (soma, t) => soma + (t.categoria.tipo === 'DESPESA' ? t.valor : -t.valor),
      0,
    ),
  )
  const paga = banco.faturasPagas.get(`${cartao.id} ${mes}`)
  return {
    cartaoId: cartao.id,
    ...resumoDaFatura(cartao, mes, hojeNaDemonstracao, total, Boolean(paga)),
    pagaEm: paga?.pagaEm ?? null,
    totalPago: paga?.total ?? null,
    mudouDepoisDePaga: paga !== undefined && paga.total !== total,
    compras: compras.map((t) => ({
      lancamentoId: t.id,
      compraId: t.cartao!.compraId,
      descricao: t.descricao,
      valor: t.valor,
      data: t.data,
      parcela: t.cartao!.parcela,
      totalDeParcelas: t.cartao!.totalDeParcelas,
      categoria: t.categoria,
    })),
  }
}

/** As faturas com algo a pagar que vencem no período, mais as atrasadas de antes (até 1 ano) (#409). */
function faturasDoPeriodo(
  banco: BancoDaDemonstracao,
  de: string,
  ate: string,
  hojeNaDemonstracao: string,
): FaturaDoPeriodo[] {
  const inicioDosAtrasos = somarAnos(hojeNaDemonstracao, -1)
  return banco.cartoes
    .filter((cartao) => cartao.nasProximasContas)
    .flatMap((cartao) => {
      const meses = new Set(
        banco.transacoes
          .filter((t) => t.cartao?.id === cartao.id)
          .map((t) => t.cartao!.fatura),
      )
      return [...meses].map((mes) => ({
        apelido: cartao.apelido,
        cor: cartao.cor,
        ...faturaDe(banco, cartao, mes, hojeNaDemonstracao),
      }))
    })
    .filter(
      ({ total, vencimento, situacao }) =>
        total > 0 &&
        vencimento <= ate &&
        (vencimento >= de ||
          (situacao === 'ATRASADA' && vencimento >= inicioDosAtrasos)),
    )
    .map(
      ({
        cartaoId,
        apelido,
        cor,
        mes,
        vencimento,
        total,
        situacao,
        pagaEm,
      }) => ({
        cartaoId,
        apelido,
        cor,
        mes,
        vencimento,
        total,
        situacao,
        pagaEm,
      }),
    )
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
}

function categoriaDoSistema() {
  return problema(
    409,
    'Categoria do sistema',
    'Categorias do sistema não podem ser alteradas nem excluídas.',
  )
}

/** Arredonda para centavos (somar números quebrados deixa "sobras" como 0.30000000000000004). */
function centavos(valor: number): number {
  return Math.round(valor * 100) / 100
}

function somar(transacoes: Transacao[]): number {
  return centavos(transacoes.reduce((soma, t) => soma + t.valor, 0))
}

/** O total é a soma dos movimentos, como na API (ADR-0047). */
function metaComTotal(banco: BancoDaDemonstracao, meta: MetaDaDemonstracao) {
  const guardado = totalGuardado(
    banco.movimentos.filter((m) => m.metaId === meta.id),
  )
  return montarMeta(meta, guardado, mesAtual())
}

/** O que entrou menos o que saiu. */
function totalGuardado(movimentos: MovimentoDaMeta[]): number {
  return centavos(
    movimentos.reduce(
      (soma, m) => soma + (m.tipo === 'GUARDAR' ? 1 : -1) * m.valor,
      0,
    ),
  )
}

function dadosDaMeta({ nome, valor, icone, cor, prazo }: MetaEnviada) {
  return {
    nome: nome.trim(),
    valor,
    icone: icone ?? 'piggy-bank',
    cor: cor ?? 'azul',
    prazo: prazo ?? null,
  }
}

/** Como na API (ADR-0046): vale o limite mais recente que começou até o mês. */
function orcamentoDoMes(banco: BancoDaDemonstracao, mes: string) {
  const linhas = banco.categorias.flatMap((c) => {
    const limite = banco.limites
      .filter((l) => l.categoriaId === c.id && l.mes <= mes)
      .sort((a, b) => b.mes.localeCompare(a.mes))[0]?.valor
    if (limite === undefined || limite === null) return []
    const gasto = somar(
      banco.transacoes.filter(
        (t) => t.categoria.id === c.id && t.data.startsWith(mes),
      ),
    )
    const { id, nome, icone, cor } = c
    return [{ id, nome, icone, cor, limite, gasto }]
  })
  return montarOrcamento(mes, linhas)
}

function definirLimite(
  banco: BancoDaDemonstracao,
  categoriaId: string,
  mes: string,
  valor: number | null,
) {
  banco.limites = [
    ...banco.limites.filter(
      (l) => l.categoriaId !== categoriaId || l.mes !== mes,
    ),
    { categoriaId, mes, valor },
  ]
}

/** Total por categoria, da que mais somou para a que menos somou, com o percentual do tipo. */
function resumoDoTipo(transacoes: Transacao[]) {
  const total = somar(transacoes)
  const porCategoria = new Map<string, Transacao[]>()
  for (const t of transacoes) {
    porCategoria.set(t.categoria.id, [
      ...(porCategoria.get(t.categoria.id) ?? []),
      t,
    ])
  }
  const categorias: ResumoDaCategoria[] = [...porCategoria.values()]
    .map((daCategoria) => {
      const totalDaCategoria = somar(daCategoria)
      return {
        id: daCategoria[0].categoria.id,
        nome: daCategoria[0].categoria.nome,
        icone: daCategoria[0].categoria.icone,
        cor: daCategoria[0].categoria.cor,
        total: totalDaCategoria,
        quantidade: daCategoria.length,
        percentual: Math.round((totalDaCategoria / total) * 1000) / 10,
      }
    })
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
  return { total, categorias }
}

/** Um id externo de exemplo: 64 dígitos hexadecimais, como os da API. */
function idExternoDeExemplo(numero: number): string {
  return numero.toString(16).padStart(64, '0')
}

/** Novo, ou já importado se a pessoa já salvou este lançamento na demonstração (#278). */
function situacaoDeExemplo(
  banco: BancoDaDemonstracao,
  numero: number,
): Pick<LinhaDaPrevia, 'situacao' | 'idExterno'> {
  const idExterno = idExternoDeExemplo(numero)
  return {
    situacao: banco.importados.has(idExterno) ? 'JA_IMPORTADO' : 'NOVO',
    idExterno,
  }
}

/** "2026-11-18" menos alguns dias, no mesmo formato. */
function diasAtras(dias: number): string {
  const dia = dataLocal(hoje())
  dia.setDate(dia.getDate() - dias)
  return paraTextoDaApi(dia)
}

/**
 * A prévia de exemplo (#277): lançamentos novos, um "talvez já lançado" igual ao lançamento mais
 * recente do banco de exemplo e um "já importado", para a revisão mostrar os três casos.
 */
export function previaDeExemplo(
  banco: BancoDaDemonstracao,
): PreviaDaImportacao {
  const categoria = (nome: string) =>
    banco.categorias.find((c) => c.nome === nome) ?? banco.categorias[0]
  const linhas: LinhaDaPrevia[] = [
    {
      data: diasAtras(1),
      descricao: 'PADARIA PÃO DOURADO',
      valor: 12.5,
      tipo: 'DESPESA',
      categoriaSugerida: categoria('Alimentação fora'),
      ...situacaoDeExemplo(banco, 1),
    },
    {
      data: diasAtras(2),
      descricao: 'IFOOD *RESTAURANTE',
      valor: 42.9,
      tipo: 'DESPESA',
      categoriaSugerida: categoria('Alimentação fora'),
      ...situacaoDeExemplo(banco, 2),
    },
    {
      data: diasAtras(3),
      descricao: 'UBER *TRIP',
      valor: 18.4,
      tipo: 'DESPESA',
      categoriaSugerida: categoria('Transporte'),
      ...situacaoDeExemplo(banco, 3),
    },
    {
      data: diasAtras(10),
      descricao: 'NETFLIX.COM',
      valor: 39.9,
      tipo: 'DESPESA',
      categoriaSugerida: categoria('Assinaturas'),
      situacao: 'JA_IMPORTADO',
      idExterno: idExternoDeExemplo(4),
    },
  ]
  const recente = [...banco.transacoes].sort((a, b) =>
    a.data < b.data ? 1 : -1,
  )[0]
  if (recente) {
    const daRecente = categoria(recente.categoria.nome)
    linhas.splice(3, 0, {
      data: recente.data,
      descricao: (recente.descricao ?? recente.categoria.nome).toUpperCase(),
      valor: recente.valor,
      tipo: daRecente.tipo,
      categoriaSugerida: daRecente,
      situacao: 'TALVEZ_JA_LANCADO',
      parecido: {
        id: recente.id,
        data: recente.data,
        valor: recente.valor,
        descricao: recente.descricao ?? undefined,
        categoria: recente.categoria.nome,
      },
    })
  }
  const datas = linhas.map((linha) => linha.data).sort()
  return {
    origem: 'Extrato de exemplo',
    de: datas[0],
    ate: datas[datas.length - 1],
    deCartao: false,
    lancamentos: linhas,
  }
}

/**
 * A fatura de exemplo (#410): duas compras novas (uma parcelada), uma que já está no cartão e o pagamento
 * da anterior, com as datas dentro da fatura escolhida.
 */
export function previaDaFaturaDeExemplo(
  banco: BancoDaDemonstracao,
  cartao: CartaoDaDemonstracao,
  fatura: string,
): PreviaDaImportacao {
  const categoria = (nome: string) =>
    banco.categorias.find((c) => c.nome === nome) ?? banco.categorias[0]
  const fechamento = fechamentoDaFatura(cartao, fatura)
  const linha = (
    dias: number,
    dados: Omit<LinhaDaPrevia, 'data' | 'tipo' | 'situacao'> &
      Partial<LinhaDaPrevia>,
  ): LinhaDaPrevia => ({
    data: somarDias(fechamento, -dias),
    tipo: 'DESPESA',
    situacao: 'NOVO',
    parcela: 1,
    totalDeParcelas: 1,
    ...dados,
  })
  const linhas = [
    linha(3, {
      descricao: 'LIVRARIA CENTRAL',
      valor: 54.9,
      categoriaSugerida: categoria('Educação'),
    }),
    linha(9, {
      descricao: 'LOJA DE CASA',
      valor: 89.9,
      categoriaSugerida: categoria('Moradia'),
      parcela: 2,
      totalDeParcelas: 6,
    }),
    linha(25, {
      descricao: 'Pagamento recebido',
      valor: 480,
      tipo: 'RECEITA',
      categoriaSugerida:
        banco.categorias.find((c) => c.tipo === 'RECEITA') ??
        banco.categorias[0],
      situacao: 'PAGAMENTO_DA_FATURA',
    }),
  ]
  const jaNoCartao = banco.transacoes.find(
    (t) =>
      t.cartao?.id === cartao.id &&
      t.cartao.fatura === fatura &&
      t.categoria.tipo === 'DESPESA',
  )
  if (jaNoCartao) {
    linhas.splice(2, 0, {
      data: jaNoCartao.data,
      descricao: (
        jaNoCartao.descricao ?? jaNoCartao.categoria.nome
      ).toUpperCase(),
      valor: jaNoCartao.valor,
      tipo: 'DESPESA',
      categoriaSugerida: categoria(jaNoCartao.categoria.nome),
      situacao: 'TALVEZ_JA_LANCADO',
      parecido: {
        id: jaNoCartao.id,
        data: jaNoCartao.data,
        valor: jaNoCartao.valor,
        descricao: jaNoCartao.descricao ?? undefined,
        categoria: jaNoCartao.categoria.nome,
      },
      parcela: jaNoCartao.cartao!.parcela,
      totalDeParcelas: jaNoCartao.cartao!.totalDeParcelas,
    })
  }
  const datas = linhas.map(({ data }) => data).sort()
  return {
    origem: 'Fatura de exemplo',
    de: datas[0],
    ate: datas[datas.length - 1],
    deCartao: true,
    lancamentos: linhas,
  }
}

/**
 * Os vencimentos do período, como a API (#302): cada um com a situação e, se pago, o lançamento.
 * As atrasadas de antes de `de` (até 1 ano atrás) também vêm.
 */
export function vencimentosDoPeriodo(
  banco: BancoDaDemonstracao,
  de: string,
  ate: string,
  hojeNaDemonstracao: string,
): Vencimento[] {
  const inicioDosAtrasos = somarAnos(hojeNaDemonstracao, -1)
  const vencimentos: Vencimento[] = []
  for (const conta of banco.contas) {
    const antes =
      de > inicioDosAtrasos
        ? vencimentosDaRegra(conta, inicioDosAtrasos, somarDias(de, -1))
        : []
    const doPeriodo = vencimentosDaRegra(conta, de, ate)
    for (const { data, parcela } of [...antes, ...doPeriodo]) {
      const pago = banco.pagamentos.find(
        (p) => p.contaId === conta.id && p.vencimento === data,
      )
      const lancamento = pago
        ? banco.transacoes.find((t) => t.id === pago.transacaoId)
        : undefined
      const situacao = lancamento
        ? 'PAGA'
        : data < hojeNaDemonstracao
          ? 'ATRASADA'
          : 'EM_ABERTO'
      // Antes do período, só entram as atrasadas.
      if (data < de && situacao !== 'ATRASADA') continue
      vencimentos.push({
        contaId: conta.id,
        descricao: conta.descricao,
        valor: conta.valor,
        vencimento: data,
        repeticao: conta.repeticao,
        parcela,
        parcelas: totalDeVencimentos(conta),
        situacao,
        categoria: conta.categoria,
        pagamento: lancamento
          ? {
              transacaoId: lancamento.id,
              valor: lancamento.valor,
              data: lancamento.data,
            }
          : null,
      })
    }
  }
  return vencimentos.sort((a, b) =>
    a.vencimento !== b.vencimento
      ? a.vencimento < b.vencimento
        ? -1
        : 1
      : a.descricao.localeCompare(b.descricao, 'pt-BR'),
  )
}

/**
 * Um `.ics` de exemplo para a demonstração (#310): um evento de dia inteiro por conta, no próximo
 * vencimento em aberto, com o aviso 1 dia antes às 9h. Mais simples que o do servidor (sem a
 * repetição), mas abre em qualquer calendário.
 */
export function calendarioDeExemplo(
  banco: BancoDaDemonstracao,
  parametros: URLSearchParams,
  hojeNaDemonstracao: string,
): string {
  const tipos = (parametros.get('tipos') ?? 'PAGAR,RECEBER').split(',')
  const comValor = parametros.get('valorNoTitulo') !== 'false'
  const nome = parametros.get('nome') || 'Guardá — Contas'
  const escapar = (texto: string) => texto.replace(/([\\;,])/g, '\\$1')
  const dia = (data: string) => data.replaceAll('-', '')
  const proximos = new Map<string, Vencimento>()
  for (const v of vencimentosDoPeriodo(
    banco,
    hojeNaDemonstracao,
    somarAnos(hojeNaDemonstracao, 1),
    hojeNaDemonstracao,
  )) {
    const tipo = v.categoria.tipo === 'RECEITA' ? 'RECEBER' : 'PAGAR'
    if (
      v.situacao === 'EM_ABERTO' &&
      tipos.includes(tipo) &&
      !proximos.has(v.contaId)
    ) {
      proximos.set(v.contaId, v)
    }
  }
  const eventos = [...proximos.values()].map((v) => {
    const acao = v.categoria.tipo === 'RECEITA' ? 'Receber' : 'Pagar'
    const valor = comValor
      ? ` · R$ ${v.valor.toFixed(2).replace('.', ',')}`
      : ''
    return {
      uid: `conta-${v.contaId}`,
      vencimento: v.vencimento,
      nome: `${acao} ${v.descricao}`,
      valor,
    }
  })
  if (tipos.includes('PAGAR')) {
    const faturas = faturasDoPeriodo(
      banco,
      hojeNaDemonstracao,
      somarAnos(hojeNaDemonstracao, 1),
      hojeNaDemonstracao,
    )
    const cartoes = banco.cartoes.map((c) =>
      cartaoComFaturas(banco, c, hojeNaDemonstracao),
    )
    for (const lembrete of lembretesDosCartoes(
      cartoes,
      faturas,
      hojeNaDemonstracao,
    )) {
      eventos.push({
        uid: `cartao-${lembrete.cartaoId}`,
        vencimento: lembrete.vencimento,
        nome: `Pagar fatura ${lembrete.apelido}`,
        valor: '',
      })
    }
  }
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Guarda//Demonstracao//PT-BR',
    `X-WR-CALNAME:${escapar(nome)}`,
  ]
  for (const { uid, vencimento, nome: titulo, valor } of eventos) {
    linhas.push(
      'BEGIN:VEVENT',
      `UID:${uid}@guarda-demonstracao`,
      `DTSTAMP:${dia(hojeNaDemonstracao)}T000000Z`,
      `DTSTART;VALUE=DATE:${dia(vencimento)}`,
      `SUMMARY:${escapar(titulo + valor)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapar(titulo)}`,
      'TRIGGER;RELATED=START:-PT15H',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  linhas.push('END:VCALENDAR')
  return linhas.join('\r\n') + '\r\n'
}
