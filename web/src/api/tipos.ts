/**
 * Tipos da API usados pelo app, derivados do arquivo gerado a partir do OpenAPI
 * (esquema.d.ts, gerado com `npm run api:tipos`; ADR-0013).
 *
 * Os campos das respostas vêm como obrigatórios no próprio OpenAPI (#77), inclusive a
 * `descricao` da transação como `string | null`. Por isso os tipos são usados como saem do
 * gerador; este arquivo só dá nomes curtos a eles.
 */
import type { components } from './esquema'

type Esquemas = components['schemas']

export type TipoCategoria = NonNullable<Esquemas['CategoriaResponse']['tipo']>

export type Categoria = Esquemas['CategoriaResponse']
export type NovaCategoria = Esquemas['CriarCategoriaRequest']
export type CategoriaEditada = Esquemas['AtualizarCategoriaRequest']

export type CategoriaResumo = Esquemas['CategoriaResumo']
/** O cartão, a parcela e a fatura de uma compra no cartão (#407, ADR-0045). */
export type NoCartao = Esquemas['NoCartao']
/**
 * Um lançamento. O `cartao` vem `null` nos que não são de cartão (o OpenAPI não diz que ele pode ser
 * nulo), e não existe na cópia que o aparelho guardou antes da #407.
 */
export type Transacao = Omit<Esquemas['TransacaoResponse'], 'cartao'> & {
  cartao?: NoCartao | null
}
export type NovaTransacao = Esquemas['CriarTransacaoRequest']
export type TransacaoEditada = Esquemas['TransacaoRequest']
/** Uma página da listagem de transações (#92): itens, número da página e se tem mais. */
export type PaginaDeTransacoes = Omit<
  Esquemas['PaginaResponseTransacaoResponse'],
  'itens'
> & { itens: Transacao[] }

export type Saldo = Esquemas['SaldoResponse']

/** Resumo por categoria do período (#95): receitas e despesas, cada uma com as suas categorias. */
export type Resumo = Esquemas['ResumoResponse']
export type ResumoDoTipo = Esquemas['ResumoDoTipo']
export type ResumoDaCategoria = Esquemas['ResumoDaCategoria']

/** Gasto por dia do período (#189): um item por dia, com zero nos dias sem despesa. */
export type ResumoDiario = Esquemas['ResumoDiarioResponse']
export type GastoDoDia = Esquemas['GastoDoDia']

/** Receitas, despesas e saldo de cada mês do período (#398), com zero nos meses sem lançamento. */
export type ResumoMensal = Esquemas['ResumoMensalResponse']
export type TotalDoMes = Esquemas['TotalDoMes']

/** Período com os dois dias incluídos, no formato da API ("2026-11-01"). */
export type Periodo = { de: string; ate: string }

/** Quem está logado (#130): só o id e o e-mail. */
export type Usuario = Esquemas['UsuarioResponse']
export type NovoCadastro = Esquemas['CadastroRequest']
/** O que dá para mudar no perfil (#193): nome e/ou avatar. */
export type PerfilEditado = Esquemas['PerfilRequest']
/** Números do perfil (#194): desde quando, sequência de dias, lançamentos e categorias. */
export type Estatisticas = Esquemas['EstatisticasResponse']
export type Credenciais = Esquemas['EntrarRequest']
export type TrocaDeSenha = Esquemas['TrocarSenhaRequest']
/** A senha nova de quem abriu o link do "esqueci a senha" (#365), com o token do link. */
export type NovaSenha = Esquemas['NovaSenhaRequest']
export type ExclusaoDeConta = Esquemas['ExcluirContaRequest']
/** Se há proteção contra robôs, e com qual chave (#366). */
export type Verificacao = Esquemas['VerificacaoResponse']
/** O token CSRF da sessão e o nome do cabeçalho em que ele volta (ADR-0020). */
export type TokenCsrf = Esquemas['CsrfResponse']

/** A prévia de um extrato (#275): nada gravado ainda. */
export type PreviaDaImportacao = Esquemas['PreviaDaImportacaoResponse']
export type LinhaDaPrevia = Esquemas['LinhaDaPreviaResponse']
export type SituacaoNaPrevia = LinhaDaPrevia['situacao']
/** Um lançamento revisado, para salvar (#276). */
export type LancamentoImportado = Esquemas['LancamentoImportadoRequest']
export type ConfirmacaoDaImportacao = Esquemas['ConfirmarImportacaoRequest']
export type ImportacaoConcluida = Esquemas['ImportacaoConcluidaResponse']

/** O orçamento de um mês (#439, ADR-0046): só as categorias com limite, e o total delas. */
export type Orcamento = Esquemas['OrcamentoResponse']
export type CategoriaNoOrcamento = Esquemas['CategoriaNoOrcamento']

/** Uma meta de economia (#443, ADR-0047), com quanto já foi guardado e quanto falta. */
export type Meta = Esquemas['MetaResponse']
/** O que se manda para criar ou editar uma meta. Só o nome e o valor são obrigatórios. */
export type MetaEnviada = Esquemas['MetaRequest']
/** Uma vez que a pessoa guardou ou retirou. */
export type MovimentoDaMeta = Esquemas['MovimentoResponse']
/** Quanto foi guardado num período, somando as metas. */
export type Guardado = Esquemas['GuardadoResponse']

/** Uma conta a pagar ou a receber (#302, ADR-0039). O tipo vem da categoria. */
export type Conta = Esquemas['ContaResponse']
/** O que se manda para criar ou editar uma conta. */
export type ContaEnviada = Esquemas['ContaRequest']
export type Repeticao = Conta['repeticao']
export type PagamentoDoVencimento = Esquemas['Pagamento']
/**
 * Um vencimento do período, com a situação. O `pagamento` vem `null` enquanto não foi pago: o
 * OpenAPI marca o campo como obrigatório, mas não diz que ele pode ser nulo.
 */
export type Vencimento = Omit<Esquemas['VencimentoResponse'], 'pagamento'> & {
  pagamento: PagamentoDoVencimento | null
  /**
   * Só no app (#409): este vencimento é a fatura de um cartão, e não uma conta. A linha leva à tela da
   * fatura e nunca abre o "Pagar", que criaria um lançamento.
   */
  fatura?: FaturaDoPeriodo
}
export type SituacaoDoVencimento = Vencimento['situacao']
/** O que se manda para pagar ou receber um vencimento (#303): valor e data de verdade. */
export type PagamentoEnviado = Esquemas['PagarContaRequest']

/** Uma fatura sem as compras: datas, total e situação (#405, ADR-0045). */
export type ResumoDaFatura = Esquemas['ResumoDaFatura']
export type SituacaoDaFatura = ResumoDaFatura['situacao']
/** Uma fatura com as compras e, se foi paga, o dia e o total daquela hora (#405). */
export type Fatura = Esquemas['FaturaResponse']
/** Uma fatura entre as contas do período, com o apelido e a cor do cartão (#409). */
export type FaturaDoPeriodo = Esquemas['FaturaDoPeriodo']
export type CompraDaFatura = Esquemas['CompraDaFatura']
/**
 * Um cartão de crédito (#403), com as faturas que a lista mostra. A `faturaAPagar` vem `null` quando
 * não há nenhuma fechada para pagar: o OpenAPI não diz que ela pode ser nula.
 */
export type Cartao = Omit<Esquemas['CartaoResponse'], 'faturaAPagar'> & {
  faturaAPagar: ResumoDaFatura | null
}
/** Uma compra no cartão com as parcelas (#404). Cada parcela é um lançamento. */
export type Compra = Esquemas['CompraResponse']
export type NovaCompra = Esquemas['LancarCompraRequest']
export type CompraEditada = Esquemas['EditarCompraRequest']
/** O que se manda para criar ou editar um cartão. Não há campo para o número dele. */
export type CartaoEnviado = Esquemas['CartaoRequest']

/**
 * A cópia dos últimos 12 meses para usar sem internet (#333, ADR-0041). Os vencimentos usam o
 * tipo `Vencimento` daqui, com o `pagamento` que pode ser nulo.
 */
export type CopiaOffline = Omit<
  Esquemas['CopiaOfflineResponse'],
  'vencimentos' | 'transacoes' | 'cartoes'
> & {
  cartoes: Cartao[]
  vencimentos: Vencimento[]
  transacoes: Transacao[]
}

export type Problema = Esquemas['Problema']
export type ErroDeCampo = Esquemas['ErroDeCampo']
