/**
 * O passo a passo de cada banco para baixar o extrato (#401).
 *
 * Regra: só entra um caminho que está na **ajuda oficial do banco**, com o link e a data em que foi
 * conferido. Blog de terceiros não vale, mesmo que pareça certo: a tela do banco muda, e um passo
 * errado faz a pessoa achar que o problema é do Guardá. Sem fonte, o banco aparece com
 * `caminhos: []`, e a tela diz isso e mostra os passos gerais.
 *
 * Ao conferir de novo, mude a data de `CONFERIDO_EM`.
 */
export type Banco = {
  nome: string
  /** Os caminhos da ajuda oficial: no app, no site ou nos dois. */
  caminhos: { onde: string; passos: string[] }[]
  /** O que vale saber antes de começar. */
  observacao?: string
  /** A página do banco de onde os passos saíram. */
  fonte?: string
}

/** Quando as fontes foram abertas e lidas pela última vez. */
export const CONFERIDO_EM = '2026-12-30'

export const BANCOS: Banco[] = [
  {
    nome: 'Nubank',
    caminhos: [
      {
        onde: 'No app',
        passos: [
          'Na tela inicial, toque em Conta.',
          'Toque em Pedir extrato e escolha o período.',
          'Toque em Exportar extrato, no fim da tela.',
          'Abra o e-mail que o Nubank mandar e baixe o arquivo OFX ou o CSV. O Guardá lê os dois.',
        ],
      },
    ],
    observacao: 'O extrato vai até ontem: o dia de hoje não entra.',
    fonte: 'https://nubank.com.br/perguntas',
  },
  {
    nome: 'Inter',
    caminhos: [
      {
        onde: 'No app',
        passos: [
          'Abra a conta e toque em Saldo.',
          'Escolha o período.',
          'Toque na seta para baixo, no canto de cima, e em Enviar por e-mail.',
          'Abra o e-mail e baixe o arquivo OFX.',
        ],
      },
      {
        onde: 'No site',
        passos: [
          'Em Conta Digital, abra Extrato e escolha o período.',
          'Clique em Exportar e escolha OFX.',
          'Clique em Continuar para baixar.',
        ],
      },
    ],
    fonte:
      'https://ajuda.inter.co/conta-digital-pessoa-fisica-e-mei/como-acessar-o-extrato-da-conta-digital-pf-kids-ou-you',
  },
  {
    nome: 'Itaú',
    caminhos: [
      {
        onde: 'No site, pelo computador',
        passos: [
          'Abra Saldo e extrato da conta e clique em Ver extrato.',
          'Clique em Salvar como.',
          'Na lista de formatos, procure OFX ou Money e clique em Salvar.',
        ],
      },
    ],
    observacao:
      'A ajuda do Itaú mostra o caminho, mas não diz quais são os formatos. Se o OFX não aparecer, veja "Outro banco".',
    fonte:
      'https://www.itau.com.br/atendimento-itau/para-voce/conta-corrente/como-consultar-o-meu-extrato-itau-e-o-que-significam-as-siglas-do-extrato',
  },
  { nome: 'Banco do Brasil', caminhos: [] },
  { nome: 'Caixa', caminhos: [] },
  { nome: 'Bradesco', caminhos: [] },
  { nome: 'Santander', caminhos: [] },
]

/** O que costuma ser igual em todos: para "Outro banco" e para os que não têm fonte oficial. */
export const PASSOS_GERAIS = [
  'Entre no site do banco pelo computador. No app, muitas vezes só sai o PDF.',
  'Abra o Extrato da conta e escolha o período. Um mês por vez é mais fácil de revisar.',
  'Procure Exportar, Salvar como ou uma seta para baixo.',
  'Escolha OFX. Ele também pode aparecer como Money ou "gerenciador financeiro".',
]
