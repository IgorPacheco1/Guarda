import { useCallback, useEffect, useState } from 'react'
import { ErroDaApi } from '../api/cliente.ts'
import type { Cartao, Fatura } from '../api/tipos.ts'
import type { Mes } from '../formatacao/datas.ts'
import {
  buscarCartaoOuCopia,
  buscarFaturaOuCopia,
  ErroForaDaCopia,
} from '../offline/comCopia.ts'
import { mensagemDoErro } from './conexao.ts'

export type EstadoDaFatura =
  | { situacao: 'carregando' }
  | { situacao: 'naoEncontrado' }
  | { situacao: 'erro'; mensagem: string }
  | { situacao: 'pronto'; fatura: Fatura }

/**
 * O cartão e uma das faturas dele (#408). Sem `mes`, abre a que falta pagar ou, sem nenhuma, a aberta.
 *
 * O cartão da última resposta continua disponível enquanto a próxima fatura carrega: o nome não some da
 * tela ao trocar de mês. Sem internet, os dois vêm da cópia do aparelho (#411). Resposta atrasada de um pedido anterior é ignorada.
 */
export function useFatura(id: string, mes: Mes | null) {
  const [tentativa, setTentativa] = useState(0)
  const pedido = `${id} ${mes} ${tentativa}`
  const [cartao, setCartao] = useState<Cartao | null>(null)
  const [recebido, setRecebido] = useState<{
    pedido: string
    estado: EstadoDaFatura
  } | null>(null)

  useEffect(() => {
    let ativo = true
    const receber = (estado: EstadoDaFatura) => {
      if (ativo) setRecebido({ pedido, estado })
    }
    async function buscar() {
      const encontrado = await buscarCartaoOuCopia(id)
      const qual =
        mes ?? encontrado.faturaAPagar?.mes ?? encontrado.faturaAberta.mes
      // O nome do cartão aparece mesmo se a fatura não estiver no aparelho.
      if (ativo) setCartao(encontrado)
      const fatura = await buscarFaturaOuCopia(id, qual)
      receber({ situacao: 'pronto', fatura })
    }
    buscar().catch((erro: unknown) =>
      receber(
        erro instanceof ErroDaApi && erro.status === 404
          ? { situacao: 'naoEncontrado' }
          : {
              situacao: 'erro',
              mensagem:
                erro instanceof ErroForaDaCopia
                  ? 'Sem internet, e esta fatura não está guardada no aparelho.'
                  : mensagemDoErro(erro),
            },
      ),
    )
    return () => {
      ativo = false
    }
  }, [id, mes, pedido])

  const recarregar = useCallback(() => setTentativa((n) => n + 1), [])
  /** Troca a fatura na tela pela que a API devolveu ao pagar, sem buscar tudo de novo. */
  const trocarFatura = useCallback(
    (fatura: Fatura) =>
      setRecebido({ pedido, estado: { situacao: 'pronto', fatura } }),
    [pedido],
  )
  const estado: EstadoDaFatura =
    recebido?.pedido === pedido ? recebido.estado : { situacao: 'carregando' }
  return { cartao, estado, recarregar, trocarFatura }
}
