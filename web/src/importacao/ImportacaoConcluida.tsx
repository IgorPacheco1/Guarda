import { CircleCheck } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import type { ImportacaoConcluida as Resultado } from '../api/tipos.ts'
import formulario from '../componentes/Formulario.module.css'
import conta from '../conta/Conta.module.css'
import type { Mes } from '../formatacao/datas.ts'
import { formatarValorDaTransacao } from '../formatacao/moeda.ts'
import { textoDoDestino, type Destino } from './destino.ts'
import styles from './Importacao.module.css'

type Props = {
  resultado: Resultado
  mes: Mes
  destino: Destino | null
  aoImportarOutro: () => void
}

/**
 * O fim da importação (#278): quantos foram salvos, as somas e o caminho para ver no Mês. Os
 * ignorados (já importados antes) e os que passaram para o cartão (#410) aparecem só quando houver.
 */
export function ImportacaoConcluida({
  resultado,
  mes,
  destino,
  aoImportarOutro,
}: Props) {
  const { salvos, ignorados, levadosParaOCartao, receitas, despesas } =
    resultado
  // O botão "Salvar" sumiu com a revisão: o foco vem para o resultado, e não volta ao topo.
  const inicio = useRef<HTMLDivElement>(null)
  useEffect(() => inicio.current?.focus(), [])
  return (
    <div className={conta.conta}>
      <div
        ref={inicio}
        className={styles.conclusao}
        role="status"
        tabIndex={-1}
      >
        <span className={styles.iconeDaConclusao} aria-hidden="true">
          <CircleCheck size={32} />
        </span>
        <p className={styles.tituloDaConclusao}>
          {salvos === 1 ? '1 lançamento salvo' : `${salvos} lançamentos salvos`}
        </p>
        {levadosParaOCartao > 0 && (
          <p className={styles.legendaDaConclusao}>
            {levadosParaOCartao === 1
              ? '1 já estava no app e passou para o cartão.'
              : `${levadosParaOCartao} já estavam no app e passaram para o cartão.`}
          </p>
        )}
        {destino && (
          <p className={styles.legendaDaConclusao}>{textoDoDestino(destino)}</p>
        )}
        {ignorados > 0 && (
          <p className={styles.legendaDaConclusao}>
            {ignorados === 1
              ? '1 já tinha sido importado e foi ignorado.'
              : `${ignorados} já tinham sido importados e foram ignorados.`}
          </p>
        )}
      </div>

      <dl className={styles.somas}>
        <div>
          <dt>Receitas</dt>
          <dd className={styles.receita}>
            {formatarValorDaTransacao(receitas, 'RECEITA')}
          </dd>
        </div>
        <div>
          <dt>Despesas</dt>
          <dd>{formatarValorDaTransacao(despesas, 'DESPESA')}</dd>
        </div>
      </dl>

      <div className={styles.acoesDaConclusao}>
        <Link
          to={
            destino
              ? `/cartoes/${destino.cartao.id}?fatura=${destino.fatura}`
              : `/mes?m=${mes}`
          }
          className={`${formulario.botaoPrincipal} ${formulario.botaoLargo} ${styles.linkComoBotao}`}
        >
          {destino ? 'Ver a fatura' : 'Ver no Mês'}
        </Link>
        <button
          type="button"
          className={`${formulario.botaoSecundario} ${formulario.botaoLargo}`}
          onClick={aoImportarOutro}
        >
          Importar outro extrato
        </button>
      </div>
    </div>
  )
}
