import type {
  Cartao,
  Categoria,
  Conta,
  Meta,
  MovimentoDaMeta,
  Transacao,
  Usuario,
} from '../api/tipos.ts'
import { faturaDaCompra, vencimentoDaFatura } from '../cartoes/ciclo.ts'
import {
  somarDias,
  somarMeses,
  ultimoVencimento,
} from '../contas/vencimentos.ts'
import { mesVizinho, paraTextoDaApi } from '../formatacao/datas.ts'

/**
 * Os "dados do servidor" da demonstração (#162), guardados só na memória da aba: recarregar a
 * página volta ao começo. Nada sai do navegador.
 */
export type BancoDaDemonstracao = {
  usuario: Usuario
  logado: boolean
  categorias: Categoria[]
  transacoes: Transacao[]
  /** Ids de transações excluídas: reenviar uma delas dá 410, como na API de verdade. */
  excluidas: Set<string>
  /** Quando a transação foi criada, para desempatar a ordem da lista (como o `criadoEm` da API). */
  ordemDeCriacao: Map<string, number>
  /** Os `idExterno` já importados (#278): importar o mesmo lançamento de novo é ignorado. */
  importados: Set<string>
  /** Contas a pagar e a receber (#305). */
  contas: Conta[]
  /** Os vencimentos pagos: cada um aponta para o lançamento que gerou (ADR-0039). */
  pagamentos: PagamentoDaDemonstracao[]
  /** Cartões de crédito (#406). As faturas são calculadas na hora, como na API. */
  cartoes: CartaoDaDemonstracao[]
  /** As faturas pagas, pela chave "id do cartão 2026-11", com o dia e o total da hora do pagamento. */
  faturasPagas: Map<string, { pagaEm: string; total: number }>
  /** Os limites do orçamento (#440): cada um vale do mês em diante; `valor` nulo tira o limite. */
  limites: LimiteDaDemonstracao[]
  /** As metas e cada vez que a pessoa guardou ou retirou (#444). O total é sempre a soma. */
  metas: MetaDaDemonstracao[]
  movimentos: MovimentoDaDemonstracao[]
}

export type MetaDaDemonstracao = Pick<
  Meta,
  'id' | 'nome' | 'valor' | 'icone' | 'cor' | 'prazo' | 'arquivada'
>

export type MovimentoDaDemonstracao = MovimentoDaMeta & { metaId: string }

export type LimiteDaDemonstracao = {
  categoriaId: string
  mes: string
  valor: number | null
}

/** O que o banco guarda de um cartão; o resto da resposta é calculado (api.ts). */
export type CartaoDaDemonstracao = Omit<
  Cartao,
  'temCompras' | 'limiteUsado' | 'faturaAPagar' | 'faturaAberta'
>

export type PagamentoDaDemonstracao = {
  contaId: string
  vencimento: string
  transacaoId: string
}

export const USUARIO_DE_EXEMPLO: Usuario = {
  id: 'demonstracao-usuario',
  email: 'pessoa@exemplo.com',
  nome: 'Pessoa de exemplo',
  avatar: 'iniciais:verde',
}

/**
 * As mesmas categorias do sistema que a API cria para toda conta (migration V2), com o ícone e a
 * cor da migration V7 (#185): nome, ícone e cor.
 */
const CATEGORIAS_DO_SISTEMA: Record<
  Categoria['tipo'],
  [string, string, string][]
> = {
  DESPESA: [
    ['Moradia', 'house', 'coral'],
    ['Contas da casa', 'zap', 'amarelo'],
    ['Mercado', 'shopping-cart', 'verde'],
    ['Alimentação fora', 'utensils', 'laranja'],
    ['Transporte', 'car', 'azul'],
    ['Saúde', 'heart-pulse', 'rosa'],
    ['Educação', 'graduation-cap', 'anil'],
    ['Vestuário', 'shirt', 'roxo'],
    ['Cuidados pessoais', 'sparkles', 'rosa'],
    ['Lazer', 'ticket', 'roxo'],
    ['Assinaturas', 'repeat', 'ciano'],
    ['Dívidas e empréstimos', 'landmark', 'coral'],
    ['Impostos e taxas', 'receipt', 'cinza'],
    ['Outras despesas', 'circle-ellipsis', 'cinza'],
  ],
  RECEITA: [
    ['Salário', 'wallet', 'menta'],
    ['Renda extra', 'briefcase', 'turquesa'],
    ['Benefícios', 'gift', 'amarelo'],
    ['Rendimentos', 'trending-up', 'verde'],
    ['Outras receitas', 'circle-plus', 'cinza'],
  ],
}

/**
 * Um id fixo por categoria, no formato dos ids da API (UUID): a Busca ignora no endereço um id de
 * outro formato, e o link de uma categoria mostraria todos os lançamentos.
 */
export function idDaCategoria(nome: string): string {
  const nomes = Object.values(CATEGORIAS_DO_SISTEMA)
    .flat()
    .map(([daLista]) => daLista)
  const numero = nomes.indexOf(nome) + 1
  return `00000000-0000-4000-8000-${String(numero).padStart(12, '0')}`
}

/** Lançamentos de um mês típico: dia, valor, categoria e descrição. */
const MES_TIPICO: [number, number, string, string | null][] = [
  [1, 92.5, 'Saúde', 'Farmácia'],
  [3, 312.4, 'Mercado', 'Compra do mês'],
  [5, 4800, 'Salário', 'Salário'],
  [8, 120, 'Transporte', 'Recarga do cartão de ônibus'],
  [10, 1450, 'Moradia', 'Aluguel'],
  [12, 189.9, 'Contas da casa', 'Luz e água'],
  [14, 64.9, 'Alimentação fora', 'Pizza com amigos'],
  [17, 86.3, 'Mercado', 'Feira'],
  [20, 39.9, 'Assinaturas', 'Streaming'],
  [22, 75, 'Lazer', 'Cinema'],
  [25, 350, 'Renda extra', 'Site para um cliente'],
  [27, 145.8, 'Mercado', null],
]

/** Cada mês um pouco diferente do outro; salário e aluguel não mudam. */
const VARIACAO_POR_MES = [1, 0.93, 1.08]
const VALORES_FIXOS = new Set(['Salário', 'Moradia'])

/**
 * Cria o banco com os dados de exemplo: as categorias do sistema e três meses de lançamentos
 * (o atual, até hoje, e os dois anteriores). Os meses são contados a partir de `agora`, para a
 * demonstração ter dados em qualquer época.
 */
export function criarBancoDeExemplo(
  agora: Date = new Date(),
): BancoDaDemonstracao {
  const categorias: Categoria[] = (['DESPESA', 'RECEITA'] as const).flatMap(
    (tipo) =>
      CATEGORIAS_DO_SISTEMA[tipo].map(([nome, icone, cor]) => ({
        id: idDaCategoria(nome),
        nome,
        tipo,
        sistema: true,
        icone,
        cor,
      })),
  )
  const porNome = new Map(categorias.map((c) => [c.nome, c]))

  const transacoes: Transacao[] = []
  VARIACAO_POR_MES.forEach((variacao, mesesAtras) => {
    MES_TIPICO.forEach(([dia, valor, nomeDaCategoria, descricao], indice) => {
      const data = new Date(
        agora.getFullYear(),
        agora.getMonth() - mesesAtras,
        dia,
      )
      if (data > agora) return // nada no futuro
      const categoria = porNome.get(nomeDaCategoria)!
      transacoes.push({
        id: `demonstracao-${mesesAtras}-${indice}`,
        valor: VALORES_FIXOS.has(nomeDaCategoria)
          ? valor
          : Math.round(valor * variacao * 100) / 100,
        data: paraTextoDaApi(data),
        descricao,
        categoria: {
          id: categoria.id,
          nome: categoria.nome,
          tipo: categoria.tipo,
          icone: categoria.icone,
          cor: categoria.cor,
        },
      })
    })
  })

  const { contas, pagamentos, lancamentosPagos } = contasDeExemplo(
    paraTextoDaApi(agora),
    porNome,
  )
  transacoes.push(...lancamentosPagos)

  return {
    usuario: USUARIO_DE_EXEMPLO,
    logado: true,
    categorias,
    transacoes,
    excluidas: new Set(),
    ordemDeCriacao: new Map(transacoes.map((t, i) => [t.id, i])),
    importados: new Set(),
    contas,
    pagamentos,
    limites: limitesDeExemplo(agora),
    ...metasDeExemplo(agora),
    ...cartoesDeExemplo(paraTextoDaApi(agora), transacoes),
  }
}

/** Um orçamento que existe desde o primeiro mês dos exemplos: as setas mostram os meses passados. */
function limitesDeExemplo(agora: Date): LimiteDaDemonstracao[] {
  const mes = paraTextoDaApi(
    new Date(agora.getFullYear(), agora.getMonth() - 2, 1),
  ).slice(0, 7)
  return [
    { categoriaId: idDaCategoria('Mercado'), mes, valor: 600 },
    { categoriaId: idDaCategoria('Alimentação fora'), mes, valor: 60 },
    { categoriaId: idDaCategoria('Lazer'), mes, valor: 90 },
    { categoriaId: idDaCategoria('Transporte'), mes, valor: 600 },
  ]
}

/** Uma viagem com prazo e uma reserva sem prazo, guardando desde o mês retrasado. */
function metasDeExemplo(agora: Date) {
  const mes = paraTextoDaApi(agora).slice(0, 7)
  const dia = (mesesAtras: number, doMes: number) =>
    paraTextoDaApi(
      new Date(agora.getFullYear(), agora.getMonth() - mesesAtras, doMes),
    )
  const viagem = 'demonstracao-meta-viagem'
  const reserva = 'demonstracao-meta-reserva'
  const metas: MetaDaDemonstracao[] = [
    {
      id: viagem,
      nome: 'Viagem para a praia',
      valor: 3000,
      icone: 'plane',
      cor: 'azul',
      prazo: mesVizinho(mes, 5),
      arquivada: false,
    },
    {
      id: reserva,
      nome: 'Reserva',
      valor: 5000,
      icone: 'piggy-bank',
      cor: 'turquesa',
      prazo: null,
      arquivada: false,
    },
  ]
  const movimentos = (
    [
      [viagem, 'GUARDAR', 700, dia(2, 5)],
      [viagem, 'RETIRAR', 100, dia(2, 20)],
      [viagem, 'GUARDAR', 300, dia(1, 5)],
      [viagem, 'GUARDAR', 300, dia(0, 1)],
      [reserva, 'GUARDAR', 750, dia(1, 6)],
    ] as const
  ).map(([metaId, tipo, valor, data], i) => ({
    id: `demonstracao-movimento-${i}`,
    metaId,
    tipo,
    valor,
    data,
  }))
  return { metas, movimentos }
}

/** Quais lançamentos de um mês típico foram no cartão, pela descrição. */
const NO_CARTAO: Record<string, string> = {
  'Compra do mês': 'demonstracao-cartao-principal',
  'Pizza com amigos': 'demonstracao-cartao-principal',
  Streaming: 'demonstracao-cartao-principal',
  Cinema: 'demonstracao-cartao-principal',
  Farmácia: 'demonstracao-cartao-loja',
}

/**
 * Dois cartões de exemplo (#406), com as datas contadas a partir de hoje: o principal acabou de fechar e
 * vence em poucos dias; o da loja está com a fatura aberta. As compras são lançamentos que já existem,
 * então nenhum total da demonstração muda. As faturas mais antigas já estão pagas.
 */
function cartoesDeExemplo(hoje: string, transacoes: Transacao[]) {
  const dia = (dias: number) => Number(somarDias(hoje, dias).slice(8))
  const cartoes: CartaoDaDemonstracao[] = [
    {
      id: 'demonstracao-cartao-principal',
      apelido: 'Cartão principal',
      cor: 'roxo',
      diaFechamento: dia(-3),
      diaVencimento: dia(5),
      limite: 3000,
      nasProximasContas: true,
      arquivado: false,
    },
    {
      id: 'demonstracao-cartao-loja',
      apelido: 'Cartão da loja',
      cor: 'ciano',
      diaFechamento: dia(10),
      diaVencimento: dia(17),
      limite: null,
      nasProximasContas: true,
      arquivado: false,
    },
  ]
  const faturasPagas: BancoDaDemonstracao['faturasPagas'] = new Map()
  for (const transacao of transacoes) {
    const cartaoId = NO_CARTAO[transacao.descricao ?? '']
    const cartao = cartoes.find((c) => c.id === cartaoId)
    if (!cartao) continue
    const fatura = faturaDaCompra(cartao, transacao.data)
    transacao.cartao = {
      id: cartaoId,
      apelido: cartao.apelido,
      cor: cartao.cor,
      compraId: transacao.id,
      parcela: 1,
      totalDeParcelas: 1,
      fatura,
    }
    // As que já venceram estão pagas: na demonstração nada está atrasado nos cartões.
    if (vencimentoDaFatura(cartao, fatura) < hoje) {
      const chave = `${cartaoId} ${fatura}`
      const antes = faturasPagas.get(chave)?.total ?? 0
      faturasPagas.set(chave, {
        pagaEm: vencimentoDaFatura(cartao, fatura),
        total: Math.round((antes + transacao.valor) * 100) / 100,
      })
    }
  }
  return { cartoes, faturasPagas }
}

/**
 * Contas de exemplo (#305), contadas a partir de hoje para a demonstração ficar igual em qualquer
 * época: uma de cada repetição e uma atrasada. O financiamento já tem as duas primeiras parcelas
 * pagas (com os lançamentos no Mês), para aparecer como "Parcela 3 de 10".
 */
function contasDeExemplo(hoje: string, porNome: Map<string, Categoria>) {
  const conta = (
    id: string,
    descricao: string,
    valor: number,
    nomeDaCategoria: string,
    primeiroVencimento: string,
    repeticao: Conta['repeticao'],
    parcelas: number | null = null,
  ): Conta => {
    const categoria = porNome.get(nomeDaCategoria)!
    return {
      id,
      descricao,
      valor,
      primeiroVencimento,
      repeticao,
      parcelas,
      meses: null,
      ultimoVencimento:
        parcelas === null
          ? null
          : ultimoVencimento(primeiroVencimento, parcelas),
      categoria: {
        id: categoria.id,
        nome: categoria.nome,
        tipo: categoria.tipo,
        icone: categoria.icone,
        cor: categoria.cor,
      },
    }
  }
  const financiamento = conta(
    'demonstracao-conta-carro',
    'Financiamento do carro',
    310,
    'Transporte',
    somarMeses(somarDias(hoje, 10), -2),
    'PARCELADA',
    10,
  )
  const contas = [
    conta(
      'demonstracao-conta-luz',
      'Conta de luz',
      189.9,
      'Contas da casa',
      somarDias(hoje, -3),
      'NAO_REPETE',
    ),
    conta(
      'demonstracao-conta-internet',
      'Internet',
      99.9,
      'Contas da casa',
      hoje,
      'MENSAL',
    ),
    conta(
      'demonstracao-conta-salario',
      'Salário',
      4800,
      'Salário',
      somarDias(hoje, 3),
      'MENSAL',
    ),
    financiamento,
    conta(
      'demonstracao-conta-ipva',
      'IPVA',
      1200,
      'Impostos e taxas',
      somarDias(hoje, 40),
      'ANUAL',
    ),
  ]
  const pagamentos: PagamentoDaDemonstracao[] = []
  const lancamentosPagos: Transacao[] = []
  for (const parcela of [0, 1]) {
    const vencimento = somarMeses(financiamento.primeiroVencimento, parcela)
    const transacaoId = `demonstracao-pagamento-carro-${parcela + 1}`
    pagamentos.push({ contaId: financiamento.id, vencimento, transacaoId })
    lancamentosPagos.push({
      id: transacaoId,
      valor: financiamento.valor,
      data: vencimento,
      descricao: financiamento.descricao,
      categoria: financiamento.categoria,
    })
  }
  return { contas, pagamentos, lancamentosPagos }
}
