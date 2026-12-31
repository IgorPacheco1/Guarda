import type { ReactNode } from 'react'
import {
  ExemploDasContas,
  ExemploDoCartao,
  ExemploDoLancar,
  ExemploDoMes,
  ExemploDosDados,
} from './Exemplos.tsx'

export type Passo = {
  /** Em qual edição da apresentação o passo entrou (edicoes.ts). */
  edicao: number
  titulo: string
  texto: string
  /** O que o desenho mostra, para o leitor de tela. */
  descricaoDoExemplo: string
  exemplo: ReactNode
}

export const PASSOS: readonly Passo[] = [
  {
    edicao: 1,
    titulo: 'Anote um gasto em segundos',
    texto:
      'Digite o valor, toque na categoria e pronto. Receita é do mesmo jeito.',
    descricaoDoExemplo: 'Exemplo: uma despesa de R$ 32,90 em Mercado',
    exemplo: <ExemploDoLancar />,
  },
  {
    edicao: 1,
    titulo: 'Veja para onde o dinheiro vai',
    texto:
      'O Mês mostra o saldo e os gastos por categoria. A Visão geral compara um mês com o outro.',
    descricaoDoExemplo:
      'Exemplo: gráfico com Moradia 60%, Mercado 27% e Transporte 13% dos gastos',
    exemplo: <ExemploDoMes />,
  },
  {
    edicao: 1,
    titulo: 'Cada parcela no mês certo',
    texto:
      'Cadastre o cartão só com um apelido. O Guardá separa as parcelas e soma a fatura.',
    descricaoDoExemplo:
      'Exemplo: uma mochila de R$ 240,00 em 3 parcelas de R$ 80,00',
    exemplo: <ExemploDoCartao />,
  },
  {
    edicao: 1,
    titulo: 'Nenhuma conta esquecida',
    texto:
      'Cadastre o que vence todo mês. O Guardá avisa no app e põe o lembrete no calendário do celular.',
    descricaoDoExemplo:
      'Exemplo: as próximas contas, com aluguel, internet e a fatura do cartão',
    exemplo: <ExemploDasContas />,
  },
  {
    edicao: 1,
    titulo: 'Os dados são seus',
    texto:
      'Traga o extrato do banco, use sem internet e leve tudo com você quando quiser. A senha do banco, nunca pedimos.',
    descricaoDoExemplo:
      'O que dá para fazer: importar o extrato, usar sem internet e exportar tudo',
    exemplo: <ExemploDosDados />,
  },
]
