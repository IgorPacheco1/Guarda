import { Sprout } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { buscarGuardado } from '../api/metas.ts'
import { mesAtual, periodoDoMes, type Mes } from '../formatacao/datas.ts'
import { Valor } from '../mes/Valor.tsx'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import planejar from '../planejar/Planejar.module.css'
import styles from './Metas.module.css'

/**
 * No Mês, quanto foi guardado nas metas (#445, protótipo 2 do M13). Fica fora do cartão do saldo, porque
 * guardar não é gasto (ADR-0047). É um extra: sem metas, num mês que ainda não chegou ou se a consulta
 * falhar, não aparece.
 */
export function GuardadoNoMes({ mes }: { mes: Mes }) {
  const { visiveis } = useValoresVisiveis()
  const [recebido, setRecebido] = useState<{
    mes: Mes
    guardado: number
  } | null>(null)
  const [busca, setBusca] = useState(0)
  const jaChegou = mes <= mesAtual()

  useEffect(() => {
    if (!jaChegou) return
    let ativo = true
    buscarGuardado(periodoDoMes(mes))
      .then(({ guardado, temMetas }) => {
        if (ativo) setRecebido(temMetas ? { mes, guardado } : null)
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [mes, jaChegou, busca])

  useEffect(() => {
    const buscarDeNovo = () => setBusca((n) => n + 1)
    window.addEventListener('online', buscarDeNovo)
    return () => window.removeEventListener('online', buscarDeNovo)
  }, [])

  if (recebido?.mes !== mes) return null
  const { guardado } = recebido
  return (
    <Link
      to={`/planejar?m=${mes}`}
      state={{ esconderValores: !visiveis }}
      className={`${planejar.cartao} ${styles.noMes}`}
    >
      <Sprout className={styles.broto} size={26} aria-hidden="true" />
      <span className={styles.textos}>
        <span className={planejar.nome}>
          {guardado < 0 ? 'Retirado das metas' : 'Guardado nas metas'}
        </span>{' '}
        <span className={styles.ritmo}>
          {guardado < 0 ? 'Não conta como receita' : 'Não conta como gasto'}
        </span>
      </span>{' '}
      <span className={styles.valorDoMovimento}>
        <Valor valor={Math.abs(guardado)} />
      </span>
    </Link>
  )
}
