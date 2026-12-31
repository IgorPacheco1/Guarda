import { listarCartoes, listarFaturasDoPeriodo } from '../api/cartoes.ts'
import type {
  Cartao,
  FaturaDoPeriodo,
  Periodo,
  Vencimento,
} from '../api/tipos.ts'
import { listarFaturasDoPeriodoOuCopia } from '../offline/comCopia.ts'
import { vencimentoDaFatura } from '../cartoes/ciclo.ts'
import { mesVizinho } from '../formatacao/datas.ts'

/**
 * A fatura com o formato de um vencimento (#409), para entrar nas mesmas listas, totais e marcas do
 * calendário das contas. O campo `fatura` diz às telas que ela não se paga por ali.
 *
 * O `contaId` é o mesmo em todas as faturas do cartão: na lista "Em aberto" aparece só a próxima, como
 * numa conta que se repete.
 */
export function vencimentoDaFaturaNaLista(fatura: FaturaDoPeriodo): Vencimento {
  const { situacao, pagaEm } = fatura
  return {
    contaId: `cartao-${fatura.cartaoId}`,
    descricao: `Fatura ${fatura.apelido}`,
    valor: fatura.total,
    vencimento: fatura.vencimento,
    repeticao: 'NAO_REPETE',
    parcela: null,
    parcelas: null,
    situacao:
      situacao === 'PAGA' || situacao === 'ATRASADA' ? situacao : 'EM_ABERTO',
    categoria: {
      id: '',
      nome: 'Cartão de crédito',
      tipo: 'DESPESA',
      icone: 'receipt',
      cor: fatura.cor,
    },
    pagamento: pagaEm
      ? { transacaoId: '', valor: fatura.total, data: pagaEm }
      : null,
    fatura,
  }
}

export async function listarFaturasComoVencimentos(
  periodo: Periodo,
): Promise<Vencimento[]> {
  return (await listarFaturasDoPeriodoOuCopia(periodo)).map(
    vencimentoDaFaturaNaLista,
  )
}

/** O vencimento mensal de um cartão, como vai para o calendário do aparelho. */
export type LembreteDoCartao = {
  cartaoId: string
  apelido: string
  vencimento: string
}

/**
 * O próximo vencimento de cada cartão, de hoje em diante e ainda não pago: as mesmas regras do `.ics` do
 * servidor. Só os cartões em uso e marcados para aparecer nas próximas contas.
 */
export function lembretesDosCartoes(
  cartoes: Cartao[],
  faturas: FaturaDoPeriodo[],
  hoje: string,
): LembreteDoCartao[] {
  return cartoes
    .filter((cartao) => cartao.nasProximasContas && !cartao.arquivado)
    .map((cartao) => {
      const pagas = new Set(
        faturas
          .filter((f) => f.cartaoId === cartao.id && f.situacao === 'PAGA')
          .map((f) => f.mes),
      )
      let mes = hoje.slice(0, 7)
      while (vencimentoDaFatura(cartao, mes) < hoje || pagas.has(mes)) {
        mes = mesVizinho(mes, 1)
      }
      return {
        cartaoId: cartao.id,
        apelido: cartao.apelido,
        vencimento: vencimentoDaFatura(cartao, mes),
      }
    })
}

export async function buscarLembretesDosCartoes(
  periodo: Periodo,
  hoje: string,
): Promise<LembreteDoCartao[]> {
  const cartoes = await listarCartoes()
  if (cartoes.length === 0) return []
  return lembretesDosCartoes(
    cartoes,
    await listarFaturasDoPeriodo(periodo),
    hoje,
  )
}
