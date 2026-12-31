import { ChevronDown, CircleAlert } from 'lucide-react'
import { useId } from 'react'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { formatarData } from '../formatacao/datas.ts'
import { formatarValorDaTransacao } from '../formatacao/moeda.ts'
import styles from './Importacao.module.css'
import { motivoDaRevisao, type ItemDaRevisao } from './revisao.ts'

type Props = {
  item: ItemDaRevisao
  aoMarcar: (marcado: boolean) => void
  aoTrocarCategoria: () => void
}

/**
 * Um lançamento na revisão (#278): marcar para salvar, a data, o valor com o sinal do tipo e a
 * categoria, que abre a folha para trocar. O motivo de um possível duplicado fica escrito embaixo.
 */
export function LinhaDaRevisao({ item, aoMarcar, aoTrocarCategoria }: Props) {
  const id = useId()
  const { linha, categoria, marcado } = item
  const descricao = linha.descricao?.trim() || 'Sem descrição'
  const motivo = motivoDaRevisao(item)
  const { parcela, totalDeParcelas = 1 } = linha

  return (
    <li className={styles.linhaDaRevisao} data-marcado={marcado || undefined}>
      <input
        id={id}
        type="checkbox"
        className={styles.marcar}
        checked={marcado}
        onChange={(evento) => aoMarcar(evento.target.checked)}
        aria-describedby={motivo ? `${id}-motivo` : undefined}
      />
      <label htmlFor={id} className={styles.textoDaLinha}>
        <span className={styles.descricaoDaLinha}>{descricao}</span>
        <span className={styles.dataDaLinha}>
          {formatarData(linha.data)}
          {totalDeParcelas > 1 && ` · Parcela ${parcela} de ${totalDeParcelas}`}
        </span>
      </label>
      <span
        className={`${styles.valorDaLinha} ${linha.tipo === 'RECEITA' ? styles.receita : ''}`}
      >
        {formatarValorDaTransacao(linha.valor, linha.tipo)}
      </span>
      <button
        type="button"
        className={styles.categoriaDaLinha}
        onClick={aoTrocarCategoria}
        aria-label={`Categoria de ${descricao}: ${categoria.nome}. Trocar`}
      >
        <IconeDaCategoria
          icone={categoria.icone}
          cor={categoria.cor}
          tamanho="mini"
        />
        <span>{categoria.nome}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {motivo && (
        <p id={`${id}-motivo`} className={styles.motivo}>
          <CircleAlert size={16} aria-hidden="true" />
          <span>{motivo}</span>
        </p>
      )}
    </li>
  )
}
