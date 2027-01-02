import { ChevronLeft } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import estilosDaConta from '../conta/Conta.module.css'
import { mesAtual, mesValido, type Mes } from '../formatacao/datas.ts'
import { ContextoDosValores } from '../mes/valoresVisiveis.ts'
import { OrcamentoDoMes } from '../planejar/OrcamentoDoMes.tsx'
import { lerEsconderValores } from '../preferencias/esconderValores.ts'

/**
 * Planejar (#440, ADR-0046): por enquanto, o orçamento do mês. As metas e o financiamento entram aqui
 * nas próximas issues do M13. Abre por um botão no Mês, e a navegação continua com 4 itens.
 *
 * O mês fica no endereço (/planejar?m=2027-01), como no Mês.
 */
export function PlanejarPagina() {
  const [parametros, setParametros] = useSearchParams()
  const m = parametros.get('m')
  const mes: Mes = mesValido(m) ? m : mesAtual()

  // O olho, como no Mês (#188). Quem fechou lá e tocou em "Planejar" chega com ele fechado.
  const { state } = useLocation()
  const [visiveis, setVisiveis] = useState(
    () =>
      !(state as { esconderValores?: boolean } | null)?.esconderValores &&
      !lerEsconderValores(),
  )
  const valores = useMemo(
    () => ({ visiveis, alternar: () => setVisiveis((v) => !v) }),
    [visiveis],
  )

  return (
    <ContextoDosValores value={valores}>
      <Link to={`/mes?m=${mes}`} className={estilosDaConta.voltar}>
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar para o Mês
      </Link>
      <CabecalhoPagina titulo="Planejar" />
      <OrcamentoDoMes
        mes={mes}
        // replace: trocar de mês não enche o histórico; "voltar" sai da tela.
        aoMudarDeMes={(novo) => setParametros({ m: novo }, { replace: true })}
      />
    </ContextoDosValores>
  )
}
