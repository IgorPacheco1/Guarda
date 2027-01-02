import { TriangleAlert } from 'lucide-react'
import type { CategoriaNoOrcamento } from '../api/tipos.ts'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import styles from './Planejar.module.css'

type DoLimite = Pick<CategoriaNoOrcamento, 'situacao' | 'resta' | 'percentual'>

/**
 * As peças de um limite, usadas em Planejar, no Mês, em Categorias e na confirmação de lançar (#441). Quem
 * usa põe a `classeDaSituacao` no elemento de fora: é ela que dá a cor.
 */

/** Quanto do limite já foi gasto. Só um desenho: o texto diz o mesmo. */
export function BarraDoLimite({ percentual }: { percentual: number }) {
  return (
    <svg className={mesStyles.trilho} aria-hidden="true">
      <rect
        className={`${mesStyles.barra} ${styles.barra}`}
        width={`${Math.min(percentual, 100)}%`}
        height="100%"
        rx="4"
      />
    </svg>
  )
}

/** "Restam R$ 102,00", "Perto do limite: restam…" ou "Passou R$ 30,00 do limite", com um ícone nos avisos. */
export function SituacaoDoLimite({
  limite,
  acabou = false,
}: {
  limite: DoLimite
  /** O mês já acabou: "Sobraram", e não "Restam". */
  acabou?: boolean
}) {
  return (
    <span className={styles.situacao}>
      {limite.situacao !== 'DENTRO' && (
        <TriangleAlert size={16} aria-hidden="true" />
      )}
      <span>
        <Texto limite={limite} acabou={acabou} />
      </span>
    </span>
  )
}

function Texto({
  limite: { situacao, resta },
  acabou,
}: {
  limite: DoLimite
  acabou: boolean
}) {
  const sobra = <Valor valor={Math.abs(resta)} />
  if (situacao === 'PASSOU') return <>Passou {sobra} do limite</>
  if (resta === 0) return <>Chegou ao limite</>
  if (acabou) return <>Sobraram {sobra}</>
  if (situacao === 'PERTO_DO_LIMITE') {
    return <>Perto do limite: restam {sobra}</>
  }
  return <>Restam {sobra}</>
}
