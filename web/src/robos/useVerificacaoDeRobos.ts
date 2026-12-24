import { useCallback, useEffect, useRef, useState } from 'react'
import { Verificacao } from './verificacao.ts'

/**
 * Liga a proteção contra robôs a um formulário (#366). Coloque um `<LugarDaVerificacao>` antes do botão
 * e chame `obterProva` ao enviar, depois de conferir os campos.
 */
export function useVerificacaoDeRobos(acao: string) {
  const lugar = useRef<HTMLDivElement>(null)
  const verificacao = useRef<Verificacao>(null)
  const [pedindo, setPedindo] = useState(false)

  useEffect(() => {
    // A demonstração não tem servidor nem e-mail para proteger (ADR-0030).
    if (!lugar.current || import.meta.env.MODE === 'demonstracao') return
    const atual = new Verificacao(lugar.current, acao, setPedindo)
    verificacao.current = atual
    return () => {
      atual.encerrar()
      verificacao.current = null
    }
  }, [acao])

  const obterProva = useCallback(
    () => verificacao.current?.obterProva() ?? Promise.resolve(undefined),
    [],
  )
  return { lugar, pedindo, obterProva }
}
