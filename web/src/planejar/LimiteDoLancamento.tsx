import type { Categoria } from '../api/tipos.ts'
import type { Mes } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import { classeDaSituacao } from './classeDaSituacao.ts'
import styles from './Planejar.module.css'
import { BarraDoLimite, SituacaoDoLimite } from './SituacaoDoLimite.tsx'
import { useLimites } from './useLimites.ts'

/**
 * Na confirmação de lançar (#441, protótipo 4 do M13): quanto ainda resta na categoria, ou quanto passou.
 * O lançamento já está feito e na tela: isto entra quando chegar, e só se a categoria tiver limite.
 * `role="status"`: o leitor de tela ouve sem perder o foco.
 */
export function LimiteDoLancamento({
  mes,
  categoria,
}: {
  mes: Mes
  categoria: Pick<Categoria, 'id' | 'nome'>
}) {
  const limite = useLimites(mes).limites.find(({ id }) => id === categoria.id)
  if (!limite) return null
  return (
    <div
      role="status"
      className={`${styles.limiteDoLancamento} ${classeDaSituacao(limite.situacao)}`}
    >
      <span className={styles.nome}>{categoria.nome}</span>{' '}
      <SituacaoDoLimite limite={limite} />
      <BarraDoLimite percentual={limite.percentual} />{' '}
      <span className={styles.secundario}>
        {formatarMoeda(limite.gasto)} de {formatarMoeda(limite.limite)}
      </span>
    </div>
  )
}
