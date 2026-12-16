import type {
  PaginaDeTransacoes,
  Periodo,
  Resumo,
  ResumoDaCategoria,
  ResumoDiario,
  ResumoDoTipo,
  Saldo,
  TipoCategoria,
  Transacao,
  Vencimento,
} from '../api/tipos.ts'

/**
 * As contas que a API faz, refeitas no app para quando não há internet (#336, ADR-0041), a partir
 * dos lançamentos da cópia. Com internet, o app continua usando os números da API.
 *
 * Dinheiro em centavos inteiros: somar 0,10 + 0,20 em número decimal do JavaScript dá
 * 0,30000000000000004; somando centavos, a conta é exata como o NUMERIC do banco (ADR-0007).
 * Os testes conferem que o resultado é o mesmo da API para os mesmos lançamentos.
 */

function centavos(valor: number): number {
  return Math.round(valor * 100)
}

function reais(emCentavos: number): number {
  return emCentavos / 100
}

/** Os lançamentos do período, nas duas pontas incluídas, na mesma ordem em que vieram. */
export function doPeriodo(
  transacoes: Transacao[],
  { de, ate }: Periodo,
): Transacao[] {
  return transacoes.filter(({ data }) => data >= de && data <= ate)
}

/** `GET /saldo`: receitas, despesas e saldo do período. */
export function saldo(transacoes: Transacao[], periodo: Periodo): Saldo {
  let receitas = 0
  let despesas = 0
  for (const transacao of doPeriodo(transacoes, periodo)) {
    if (transacao.categoria.tipo === 'RECEITA')
      receitas += centavos(transacao.valor)
    else despesas += centavos(transacao.valor)
  }
  return {
    de: periodo.de,
    ate: periodo.ate,
    receitas: reais(receitas),
    despesas: reais(despesas),
    saldo: reais(receitas - despesas),
  }
}

/**
 * Percentual com uma casa, arredondado "de escola" (HALF_UP), como `TransacaoService.percentual`
 * no backend: em inteiros, para 33,35 virar 33,4 sem erro de arredondamento no meio.
 */
export function percentual(parte: number, total: number): number {
  return Math.floor((2 * parte * 1000 + total) / (2 * total)) / 10
}

const ordemDoNome = new Intl.Collator('pt-BR').compare

function resumoDoTipo(
  transacoes: Transacao[],
  tipo: TipoCategoria,
): ResumoDoTipo {
  const porCategoria = new Map<
    string,
    { categoria: Transacao['categoria']; total: number; quantidade: number }
  >()
  for (const transacao of transacoes) {
    if (transacao.categoria.tipo !== tipo) continue
    const atual = porCategoria.get(transacao.categoria.id) ?? {
      categoria: transacao.categoria,
      total: 0,
      quantidade: 0,
    }
    atual.total += centavos(transacao.valor)
    atual.quantidade += 1
    porCategoria.set(transacao.categoria.id, atual)
  }
  const linhas = [...porCategoria.values()].sort(
    (a, b) =>
      b.total - a.total || ordemDoNome(a.categoria.nome, b.categoria.nome),
  )
  const total = linhas.reduce((soma, linha) => soma + linha.total, 0)
  return {
    total: reais(total),
    categorias: linhas.map(
      ({ categoria, total: daCategoria, quantidade }): ResumoDaCategoria => ({
        id: categoria.id,
        nome: categoria.nome,
        icone: categoria.icone,
        cor: categoria.cor,
        total: reais(daCategoria),
        quantidade,
        percentual: percentual(daCategoria, total),
      }),
    ),
  }
}

/** `GET /resumo`: por categoria, da que mais somou para a que menos somou (empate: pelo nome). */
export function resumo(transacoes: Transacao[], periodo: Periodo): Resumo {
  const doPeriodoPedido = doPeriodo(transacoes, periodo)
  return {
    de: periodo.de,
    ate: periodo.ate,
    receitas: resumoDoTipo(doPeriodoPedido, 'RECEITA'),
    despesas: resumoDoTipo(doPeriodoPedido, 'DESPESA'),
  }
}

/** Os dias de `de` até `ate` ("2026-12-01"…), em ordem. */
function diasEntre({ de, ate }: Periodo): string[] {
  const dias: string[] = []
  const dia = new Date(`${de}T00:00:00Z`)
  const fim = new Date(`${ate}T00:00:00Z`)
  while (dia <= fim) {
    dias.push(dia.toISOString().slice(0, 10))
    dia.setUTCDate(dia.getUTCDate() + 1)
  }
  return dias
}

/** `GET /resumo/diario`: as despesas de cada dia, com zero nos dias sem gasto. */
export function resumoDiario(
  transacoes: Transacao[],
  periodo: Periodo,
): ResumoDiario {
  const porDia = new Map<string, number>()
  for (const transacao of doPeriodo(transacoes, periodo)) {
    if (transacao.categoria.tipo !== 'DESPESA') continue
    porDia.set(
      transacao.data,
      (porDia.get(transacao.data) ?? 0) + centavos(transacao.valor),
    )
  }
  const dias = diasEntre(periodo).map((data) => ({
    data,
    total: reais(porDia.get(data) ?? 0),
  }))
  const total = [...porDia.values()].reduce((soma, valor) => soma + valor, 0)
  return { de: periodo.de, ate: periodo.ate, total: reais(total), dias }
}

/**
 * `GET /transacoes`: uma página, da mais recente para a mais antiga. A cópia vem da mais antiga
 * para a mais recente (data, criação, id), então a ordem da API é a cópia de trás para frente.
 */
export function pagina(
  transacoes: Transacao[],
  numero: number,
  tamanho: number,
): PaginaDeTransacoes {
  const recentesPrimeiro = [...transacoes].reverse()
  const inicio = (numero - 1) * tamanho
  return {
    itens: recentesPrimeiro.slice(inicio, inicio + tamanho),
    pagina: numero,
    tamanho,
    temMais: recentesPrimeiro.length > inicio + tamanho,
  }
}

/** Um ano antes de `dia` ("2026-12-10" → "2025-12-10"; 29/02 → 28/02). */
function umAnoAntes(dia: string): string {
  const ano = Number(dia.slice(0, 4)) - 1
  const mesEDia = dia.slice(5) === '02-29' ? '02-28' : dia.slice(5)
  return `${ano}-${mesEDia}`
}

/**
 * `GET /contas/vencimentos`: os do período e as atrasadas de antes (até 1 ano), como o
 * `ContaService`. A situação é refeita com a data de hoje: uma conta em aberto na hora da cópia
 * pode ter virado atrasada desde então.
 */
export function vencimentosDoPeriodo(
  vencimentos: Vencimento[],
  periodo: Periodo,
  hoje: string,
): Vencimento[] {
  const inicioDasAtrasadas = umAnoAntes(hoje)
  return vencimentos
    .map((vencimento) =>
      vencimento.situacao === 'PAGA'
        ? vencimento
        : {
            ...vencimento,
            situacao:
              vencimento.vencimento < hoje
                ? ('ATRASADA' as const)
                : ('EM_ABERTO' as const),
          },
    )
    .filter(
      (vencimento) =>
        (vencimento.vencimento >= periodo.de &&
          vencimento.vencimento <= periodo.ate) ||
        (vencimento.situacao === 'ATRASADA' &&
          vencimento.vencimento < periodo.de &&
          vencimento.vencimento >= inicioDasAtrasadas),
    )
}
