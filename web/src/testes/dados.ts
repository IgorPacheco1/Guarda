import { http, HttpResponse } from 'msw/http'
import type {
  Cartao,
  Categoria,
  Conta,
  Fatura,
  FaturaDoPeriodo,
  Meta,
  Orcamento,
  PaginaDeTransacoes,
  Resumo,
  ResumoDaCategoria,
  ResumoDiario,
  ResumoMensal,
  Transacao,
  Usuario,
  Vencimento,
} from '../api/tipos.ts'
import { periodoDoMes } from '../formatacao/datas.ts'
import { montarMeta } from '../metas/situacao.ts'
import { montarOrcamento } from '../planejar/montarOrcamento.ts'
import { API } from './servidor.ts'

/**
 * Dados de exemplo para os testes de tela, no mesmo formato que a API devolve.
 * Cada teste usa estes e muda só o que importa para ele.
 */
/** A pessoa logada nos testes de tela. */
export const USUARIO: Usuario = {
  id: '00000000-0000-4000-8000-0000000000f1',
  email: 'ana@email.com',
  nome: 'Ana',
  avatar: 'iniciais:cinza',
}

export const MERCADO: Categoria = {
  id: '00000000-0000-4000-8000-000000000001',
  nome: 'Mercado',
  tipo: 'DESPESA',
  sistema: true,
  icone: 'shopping-cart',
  cor: 'verde',
}

export const TRANSPORTE: Categoria = {
  id: '00000000-0000-4000-8000-000000000002',
  nome: 'Transporte',
  tipo: 'DESPESA',
  sistema: false,
  icone: 'car',
  cor: 'azul',
}

export const SALARIO: Categoria = {
  id: '00000000-0000-4000-8000-000000000003',
  nome: 'Salário',
  tipo: 'RECEITA',
  sistema: true,
  icone: 'wallet',
  cor: 'menta',
}

export const CATEGORIAS = [MERCADO, TRANSPORTE, SALARIO]

export function transacao(dados: Partial<Transacao> = {}): Transacao {
  return {
    id: '00000000-0000-4000-8000-0000000000aa',
    valor: 12.9,
    data: '2026-11-05',
    descricao: null,
    categoria: {
      id: MERCADO.id,
      nome: MERCADO.nome,
      tipo: MERCADO.tipo,
      icone: MERCADO.icone,
      cor: MERCADO.cor,
    },
    ...dados,
  }
}

export function resumoDe(categoria: Categoria) {
  const { id, nome, tipo, icone, cor } = categoria
  return { id, nome, tipo, icone, cor }
}

/** Uma conta a pagar (#305): por padrão, a internet de todo mês, na categoria Transporte. */
export function conta(dados: Partial<Conta> = {}): Conta {
  return {
    id: '00000000-0000-4000-8000-0000000000c1',
    descricao: 'Internet',
    valor: 99.9,
    primeiroVencimento: '2026-11-10',
    repeticao: 'MENSAL',
    parcelas: null,
    meses: null,
    ultimoVencimento: null,
    categoria: resumoDe(TRANSPORTE),
    ...dados,
  }
}

/** Um vencimento como `GET /contas/vencimentos` devolve (#302): por padrão, em aberto. */
export function vencimento(dados: Partial<Vencimento> = {}): Vencimento {
  return {
    contaId: '00000000-0000-4000-8000-0000000000c1',
    descricao: 'Internet',
    valor: 99.9,
    vencimento: '2026-12-10',
    repeticao: 'MENSAL',
    parcela: null,
    parcelas: null,
    situacao: 'EM_ABERTO',
    categoria: resumoDe(TRANSPORTE),
    pagamento: null,
    ...dados,
  }
}

/**
 * Um cartão (#406), que fecha dia 28 e vence dia 5, como a API devolve em 29/12/2026: a fatura de
 * janeiro fechou ontem, e a de fevereiro está aberta.
 */
export function cartao(dados: Partial<Cartao> = {}): Cartao {
  return {
    id: '00000000-0000-4000-8000-0000000000d1',
    apelido: 'Roxinho',
    cor: 'roxo',
    diaFechamento: 28,
    diaVencimento: 5,
    limite: 3000,
    nasProximasContas: true,
    arquivado: false,
    temCompras: true,
    limiteUsado: 811.9,
    faturaAPagar: {
      mes: '2027-01',
      fechamento: '2026-12-28',
      vencimento: '2027-01-05',
      total: 570.2,
      situacao: 'FECHADA',
    },
    faturaAberta: {
      mes: '2027-02',
      fechamento: '2027-01-28',
      vencimento: '2027-02-05',
      total: 241.7,
      situacao: 'ABERTA',
    },
    ...dados,
  }
}

/** A fatura de janeiro do `cartao()`, fechada, com uma compra, uma parcela e um estorno (#408). */
export function fatura(dados: Partial<Fatura> = {}): Fatura {
  const compra = {
    compraId: '00000000-0000-4000-8000-0000000000e1',
    parcela: 1,
    totalDeParcelas: 1,
    categoria: resumoDe(MERCADO),
  }
  return {
    cartaoId: cartao().id,
    mes: '2027-01',
    fechamento: '2026-12-28',
    vencimento: '2027-01-05',
    total: 570.2,
    situacao: 'FECHADA',
    pagaEm: null,
    totalPago: null,
    mudouDepoisDePaga: false,
    compras: [
      {
        ...compra,
        lancamentoId: 'supermercado',
        descricao: 'Supermercado',
        valor: 456.9,
        data: '2026-12-23',
      },
      {
        ...compra,
        lancamentoId: 'mochila',
        descricao: null,
        valor: 133.3,
        data: '2026-12-06',
        parcela: 2,
        totalDeParcelas: 3,
      },
      {
        ...compra,
        lancamentoId: 'estorno',
        descricao: 'Devolução',
        valor: 20,
        data: '2026-12-05',
        categoria: resumoDe(SALARIO),
      },
    ],
    ...dados,
  }
}

/** A fatura de janeiro do `cartao()` entre as contas do período (#409). */
export function faturaDoPeriodo(
  dados: Partial<FaturaDoPeriodo> = {},
): FaturaDoPeriodo {
  return {
    cartaoId: cartao().id,
    apelido: 'Roxinho',
    cor: 'roxo',
    mes: '2027-01',
    vencimento: '2027-01-05',
    total: 570.2,
    situacao: 'FECHADA',
    pagaEm: null,
    ...dados,
  }
}

/** O resumo de uma categoria, como vem dentro de uma conta ou de um vencimento. */
export const CATEGORIA_DO_SALARIO = resumoDe(SALARIO)

/** Uma página da listagem de transações, como a API devolve (#92). */
export function pagina(
  itens: Transacao[],
  dados: Partial<Omit<PaginaDeTransacoes, 'itens'>> = {},
): PaginaDeTransacoes {
  return { itens, pagina: 1, tamanho: 50, temMais: false, ...dados }
}

/** R$ 1.200,00 de R$ 3.000,00 para uma viagem, sem prazo (#444). `hoje`: o mês do teste. */
export function meta(
  dados: Partial<Parameters<typeof montarMeta>[0]> & { guardado?: number } = {},
  mesDeHoje = '2027-01',
): Meta {
  const { guardado = 1200, ...resto } = dados
  return montarMeta(
    {
      id: '00000000-0000-4000-8000-0000000000e1',
      nome: 'Viagem',
      valor: 3000,
      icone: 'plane',
      cor: 'azul',
      prazo: null,
      arquivada: false,
      ...resto,
    },
    guardado,
    mesDeHoje,
  )
}

/** O orçamento do mês só com o Mercado, com limite de R$ 600,00 (#441). */
export function orcamentoDoMercado(mes: string, gasto: number): Orcamento {
  const { id, nome, icone, cor } = MERCADO
  return montarOrcamento(mes, [{ id, nome, icone, cor, limite: 600, gasto }])
}

/** Um resumo por categoria, como a API devolve (#95). Sem nada, é um mês sem lançamentos. */
export function resumo(
  dados: {
    de?: string | null
    ate?: string | null
    despesas?: ResumoDaCategoria[]
    receitas?: ResumoDaCategoria[]
  } = {},
): Resumo {
  const doTipo = (categorias: ResumoDaCategoria[] = []) => ({
    total: categorias.reduce((soma, c) => soma + c.total, 0),
    categorias,
  })
  return {
    de: dados.de ?? '2026-11-01',
    ate: dados.ate ?? '2026-11-30',
    despesas: doTipo(dados.despesas),
    receitas: doTipo(dados.receitas),
  }
}

/**
 * Gasto por dia do período (#189), como a API devolve: um item por dia, de `de` até `ate`, com
 * zero nos dias que não estão em `gastos` ({ '2026-11-03': 52.9 }).
 */
export function resumoDiario(
  de: string,
  ate: string,
  gastos: Record<string, number> = {},
): ResumoDiario {
  const dias: ResumoDiario['dias'] = []
  const [ano, mes, primeiro] = de.split('-').map(Number)
  const ultimo = Number(ate.slice(8))
  for (let dia = primeiro; dia <= ultimo; dia++) {
    const data = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
    dias.push({ data, total: gastos[data] ?? 0 })
  }
  const total = Object.values(gastos).reduce((soma, valor) => soma + valor, 0)
  return { de, ate, total: Math.round(total * 100) / 100, dias }
}

/**
 * Totais de cada mês (#398), como a API devolve. Cada mês vem como [mês, receitas, despesas]; os
 * totais do período são a soma deles.
 */
export function resumoMensal(
  linhas: [mes: string, receitas: number, despesas: number][],
): ResumoMensal {
  const meses = linhas.map(([mes, receitas, despesas]) => ({
    mes,
    receitas,
    despesas,
    saldo: receitas - despesas,
  }))
  const receitas = meses.reduce((soma, m) => soma + m.receitas, 0)
  const despesas = meses.reduce((soma, m) => soma + m.despesas, 0)
  return {
    de: `${linhas[0][0]}-01`,
    ate: periodoDoMes(linhas[linhas.length - 1][0]).ate,
    receitas,
    despesas,
    saldo: receitas - despesas,
    meses,
  }
}

/**
 * Respostas "de sempre" da API: as categorias acima e um mês vazio. Cada teste pode trocar
 * uma delas com `servidor.use(...)` (a resposta combinada por último é a que vale).
 */
export function respostasPadrao() {
  return [
    http.get(`${API}/categorias`, () => HttpResponse.json(CATEGORIAS)),
    http.get(`${API}/transacoes`, () => HttpResponse.json(pagina([]))),
    // Sem contas: o cartão "Próximas contas" do Mês não aparece (#308).
    http.get(`${API}/contas/vencimentos`, () => HttpResponse.json([])),
    http.get(`${API}/resumo`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      return HttpResponse.json(
        resumo({ de: parametros.get('de'), ate: parametros.get('ate') }),
      )
    }),
    http.get(`${API}/resumo/diario`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      return HttpResponse.json(
        resumoDiario(parametros.get('de') ?? '', parametros.get('ate') ?? ''),
      )
    }),
    // Sem limites: nenhum aviso de orçamento aparece (#441).
    http.get(`${API}/orcamento/:mes`, ({ params }) =>
      HttpResponse.json(montarOrcamento(String(params.mes), [])),
    ),
    http.get(`${API}/metas`, () => HttpResponse.json([])),
    // Antes de qualquer `/metas/:id`: sem meta nenhuma, o Mês não mostra o guardado (#445).
    http.get(`${API}/metas/guardado`, () =>
      HttpResponse.json({ de: '', ate: '', guardado: 0, temMetas: false }),
    ),
    http.get(`${API}/saldo`, ({ request }) => {
      const parametros = new URL(request.url).searchParams
      return HttpResponse.json({
        de: parametros.get('de'),
        ate: parametros.get('ate'),
        receitas: 0,
        despesas: 0,
        saldo: 0,
      })
    }),
  ]
}

/**
 * Respostas de sessão que valem em todo teste (ligadas em configuracao.ts): quem está logado e o
 * token CSRF. Um teste que precise de outra coisa (401, token vencido) combina a sua com
 * `servidor.use(...)`, que tem prioridade.
 */
/** As estatísticas do perfil nos testes (#194). */
export const ESTATISTICAS = {
  desde: '2026-11-01',
  sequenciaDeDias: 3,
  totalDeLancamentos: 42,
  totalDeCategorias: 1,
}

/** Uma cópia para usar sem internet sem nada dentro (#335). */
export const COPIA_VAZIA = {
  geradaEm: '2026-12-10T16:50:00Z',
  de: '2026-01-01',
  ate: '2026-12-31',
  vencimentosAte: '2027-03-31',
  transacoes: [],
  categorias: [],
  contas: [],
  vencimentos: [],
  cartoes: [],
  faturas: [],
}

export function sessaoPadrao() {
  return [
    http.get(`${API}/eu`, () => HttpResponse.json(USUARIO)),
    // Sem cartão de crédito (#407): o Lançar e a Busca ficam como sempre foram.
    http.get(`${API}/cartoes`, () => HttpResponse.json([])),
    http.get(`${API}/cartoes/faturas`, () => HttpResponse.json([])),
    // Números do perfil (#194), que a tela Conta pede ao abrir.
    http.get(`${API}/eu/estatisticas`, () => HttpResponse.json(ESTATISTICAS)),
    // A cópia para usar sem internet (#335), pedida quando a sessão é confirmada. Por padrão o
    // servidor falso não entrega nenhuma: sem cópia no aparelho, uma falha de rede nos testes
    // continua sendo erro (#336). Quem testa o offline guarda a cópia ou combina esta resposta.
    http.get(`${API}/eu/copia-offline`, () =>
      HttpResponse.json(
        { title: 'Indisponível', status: 503, detail: 'Sem cópia nos testes.' },
        { status: 503 },
      ),
    ),
    // Sem proteção contra robôs (#366): quem testa a verificação combina outra resposta.
    http.get(`${API}/auth/verificacao`, () =>
      HttpResponse.json({ chaveDoSite: null }),
    ),
    http.get(`${API}/auth/csrf`, () =>
      HttpResponse.json({ token: 'token-de-teste', cabecalho: 'X-XSRF-TOKEN' }),
    ),
  ]
}
