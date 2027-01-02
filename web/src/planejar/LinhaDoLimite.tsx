import { Link } from 'react-router'
import type { CategoriaNoOrcamento } from '../api/tipos.ts'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { periodoDoMes, type Mes } from '../formatacao/datas.ts'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import { classeDaSituacao } from './classeDaSituacao.ts'
import styles from './Planejar.module.css'
import { BarraDoLimite, SituacaoDoLimite } from './SituacaoDoLimite.tsx'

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
  const classe = `${styles.linha} ${classeDaSituacao(categoria.situacao)}`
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
      <BarraDoLimite percentual={categoria.percentual} />
      <SituacaoDoLimite limite={categoria} acabou={acabou} />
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
