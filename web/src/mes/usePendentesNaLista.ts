import { useEffect, useState } from 'react'
import type { Categoria, Transacao } from '../api/tipos.ts'
import { lerCategorias, type LancamentoNaFila } from '../fila/banco.ts'
import type { Mes } from '../formatacao/datas.ts'
import { pendentesDoMes, type LancamentoPendente } from './pendentes.ts'

/**
 * Os lançamentos aguardando envio que a lista do Mês mostra (#337).
 *
 * Quando um deles é confirmado, ele sai da fila na hora, mas a lista do servidor só chega um
 * pouco depois. Para o item não sumir e voltar (piscar), quem saiu da fila continua na tela até a
 * lista nova chegar; e quem já está na lista do servidor (mesmo id) não aparece duas vezes.
 *
 * `transacoes` é a lista confirmada que está na tela, ou `null` enquanto carrega.
 */
export function usePendentesNaLista(
  fila: LancamentoNaFila[],
  mes: Mes,
  transacoes: Transacao[] | null,
): { naLista: LancamentoPendente[]; aguardando: number } {
  const categorias = useCategoriasDoAparelho(fila.length)
  const pendentes = pendentesDoMes(fila, mes, categorias)

  // Guardar o que mudou desde o último desenho, como a documentação do React sugere para
  // "estado que depende de props anteriores", sem efeito e sem desenho a mais.
  const [anterior, setAnterior] = useState({ fila, transacoes })
  const [saindo, setSaindo] = useState<LancamentoPendente[]>([])
  if (anterior.transacoes !== transacoes) {
    // Chegou uma lista nova do servidor: quem estava saindo já está nela (ou não é deste mês).
    setAnterior({ fila, transacoes })
    setSaindo([])
  } else if (anterior.fila !== fila) {
    const antes = pendentesDoMes(anterior.fila, mes, categorias)
    const foram = antes.filter(
      (pendente) => !fila.some((lancamento) => lancamento.id === pendente.id),
    )
    setAnterior({ fila, transacoes })
    if (foram.length > 0) setSaindo((atual) => [...atual, ...foram])
  }

  const naLista = new Set((transacoes ?? []).map(({ id }) => id))
  return {
    naLista: [...pendentes, ...saindo].filter(({ id }) => !naLista.has(id)),
    aguardando: pendentes.length,
  }
}

/**
 * As categorias guardadas no aparelho (as da última vez com internet), para mostrar o nome e o
 * tipo de um lançamento que ainda não foi enviado. Relê quando a fila muda de tamanho.
 */
function useCategoriasDoAparelho(tamanhoDaFila: number): Categoria[] {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  useEffect(() => {
    if (tamanhoDaFila === 0) return
    let ativo = true
    lerCategorias()
      .then((lidas) => {
        if (ativo) setCategorias(lidas)
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [tamanhoDaFila])
  return categorias
}
