import { useCallback, useEffect, useMemo, useState } from 'react'
import { buscarOrcamento } from '../api/orcamento.ts'
import type { Orcamento } from '../api/tipos.ts'
import type { Mes } from '../formatacao/datas.ts'
import { useConsulta, type Consulta } from '../visaoGeral/useConsulta.ts'

/**
 * O orçamento do mês (#440). `trocar` põe na tela o que a API devolveu depois de mudar um limite, sem
 * voltar para o "carregando". Quando a conexão volta, busca de novo.
 */
export function useOrcamento(mes: Mes) {
  const consulta = useMemo(() => () => buscarOrcamento(mes), [mes])
  const { dados: daApi, tentarDeNovo: buscarDeNovo } = useConsulta(
    consulta,
    'Não foi possível carregar o orçamento.',
  )
  const [trocado, setTrocado] = useState<Orcamento | null>(null)

  const tentarDeNovo = useCallback(() => {
    setTrocado(null)
    buscarDeNovo()
  }, [buscarDeNovo])

  useEffect(() => {
    window.addEventListener('online', tentarDeNovo)
    return () => window.removeEventListener('online', tentarDeNovo)
  }, [tentarDeNovo])

  const dados: Consulta<Orcamento> =
    trocado?.mes === mes ? { situacao: 'pronto', resposta: trocado } : daApi
  return { dados, tentarDeNovo, trocar: setTrocado }
}
