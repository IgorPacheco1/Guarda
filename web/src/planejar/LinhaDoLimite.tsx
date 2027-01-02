import { TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import type { CategoriaNoOrcamento } from '../api/tipos.ts'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { periodoDoMes, type Mes } from '../formatacao/datas.ts'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import styles from './Planejar.module.css'

const CLASSE_DA_SITUACAO = {
  DENTRO: styles.dentro,
  PERTO_DO_LIMITE: styles.perto,
  PASSOU: styles.passou,
}

type Props = {
  categoria: CategoriaNoOrcamento
  mes: Mes
  /** O mês já acabou: o limite não muda mais, e a linha leva aos lançamentos dele. */
  acabou: boolean
  aoEditar: (categoria: CategoriaNoOrcamento) => void
}

/**
 * Uma categoria no orçamento (#440): o gasto, o limite, a barra e quanto resta. A situação aparece em
 * texto e com um ícone, e não só na cor. Tocar muda o limite; num mês que já acabou, abre a Busca.
 */
export function LinhaDoLimite({ categoria, mes, acabou, aoEditar }: Props) {
  const classe = `${styles.linha} ${CLASSE_DA_SITUACAO[categoria.situacao]}`
  const conteudo = (
    <>
      <IconeDaCategoria
        icone={categoria.icone}
        cor={categoria.cor}
        tamanho="pequeno"
      />
      <span className={styles.nome}>{categoria.nome}</span>{' '}
      <span className={styles.valores}>
        <strong>
          <Valor valor={categoria.gasto} />
        </strong>{' '}
        <span className={styles.secundario}>
          de <Valor valor={categoria.limite} />
        </span>
      </span>{' '}
      <svg className={mesStyles.trilho} aria-hidden="true">
        <rect
          className={`${mesStyles.barra} ${styles.barra}`}
          width={`${Math.min(categoria.percentual, 100)}%`}
          height="100%"
          rx="4"
        />
      </svg>
      <span className={styles.situacao}>
        {categoria.situacao !== 'DENTRO' && (
          <TriangleAlert size={16} aria-hidden="true" />
        )}
        <span>
          <TextoDaSituacao categoria={categoria} acabou={acabou} />
        </span>
      </span>
    </>
  )

  if (acabou) {
    const filtro = { categoriaId: categoria.id, ...periodoDoMes(mes) }
    return (
      <Link className={classe} to={`/buscar?${new URLSearchParams(filtro)}`}>
        {conteudo}
      </Link>
    )
  }
  return (
    <button
      type="button"
      className={classe}
      onClick={() => aoEditar(categoria)}
    >
      {conteudo}
      <span className={mesStyles.somenteParaLeitor}>. Mudar o limite</span>
    </button>
  )
}

function TextoDaSituacao({
  categoria: { situacao, resta },
  acabou,
}: {
  categoria: CategoriaNoOrcamento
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
