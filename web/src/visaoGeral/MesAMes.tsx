import { useEffect, useRef, useState } from 'react'
import type { TotalDoMes } from '../api/tipos.ts'
import { formatarMes } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import mesStyles from '../mes/Mes.module.css'
import { useEscolhaNoGrafico } from '../mes/useEscolhaNoGrafico.ts'
import { Valor } from '../mes/Valor.tsx'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import styles from './VisaoGeral.module.css'

/** Medidas do desenho de um mês: duas barras de 8, com um respiro nos lados e entre elas. */
const LARGURA_DO_MES = 20
const LARGURA_DA_BARRA = 8
const ALTURA = 120
const ALTURA_MAXIMA_DA_BARRA = 112

/** Até aqui os meses cabem na tela; com mais, o gráfico rola para o lado. */
const MESES_SEM_ROLAR = 12

/**
 * O gráfico mês a mês da Visão geral (#399): duas barras por mês, quanto recebeu e quanto gastou, e
 * em cima o mês escolhido com os dois valores escritos, para a informação não depender só da cor.
 *
 * Como no gasto por dia, o desenho é SVG feito à mão, com as medidas em atributos (CSP estrita).
 * Com muitos meses, rola para o lado e abre nos mais recentes.
 */
export function MesAMes({ meses }: { meses: TotalDoMes[] }) {
  const { visiveis } = useValoresVisiveis()
  const [posicao, setPosicao] = useState(meses.length - 1)
  const rolagem = useRef<HTMLDivElement>(null)
  const colunaEscolhida = useRef<HTMLDivElement>(null)
  const rolaParaOLado = meses.length > MESES_SEM_ROLAR
  const escolhido = meses[posicao]
  const nome = formatarMes(escolhido.mes)
  const escolha = useEscolhaNoGrafico({
    posicao,
    quantidade: meses.length,
    salto: 12,
    arrastar: !rolaParaOLado,
    aoEscolher: setPosicao,
  })

  // O mês escolhido fica sempre à vista: ao abrir (o mais recente) e ao andar pelo teclado.
  useEffect(() => {
    const area = rolagem.current
    const coluna = colunaEscolhida.current
    if (!area || !coluna) return
    const inicio = coluna.offsetLeft
    const fim = inicio + coluna.offsetWidth
    if (inicio < area.scrollLeft) area.scrollLeft = inicio
    else if (fim > area.scrollLeft + area.clientWidth) {
      area.scrollLeft = fim - area.clientWidth
    }
  }, [posicao])

  const maior = Math.max(...meses.flatMap((m) => [m.receitas, m.despesas]))
  const altura = (valor: number) =>
    maior > 0 ? (valor / maior) * ALTURA_MAXIMA_DA_BARRA : 0
  const maisDeUmAno = meses[0].mes.slice(0, 4) !== meses.at(-1)!.mes.slice(0, 4)

  return (
    <section className={styles.cartao} aria-labelledby="titulo-mes-a-mes">
      <h2 id="titulo-mes-a-mes" className={mesStyles.tituloDoResumo}>
        Mês a mês
      </h2>

      <div>
        <strong>{nome}</strong>
        <dl className={styles.mesEscolhido}>
          <div>
            <dt>
              <span className={styles.amostraRecebeu} aria-hidden="true" />
              Recebeu
            </dt>
            <dd>
              <Valor valor={escolhido.receitas} />
            </dd>
          </div>
          <div>
            <dt>
              <span className={styles.amostraGastou} aria-hidden="true" />
              Gastou
            </dt>
            <dd>
              <Valor valor={escolhido.despesas} />
            </dd>
          </div>
        </dl>
      </div>

      <div ref={rolagem} className={styles.rolagem}>
        <div
          {...escolha}
          className={
            rolaParaOLado
              ? styles.meses
              : `${styles.meses} ${styles.mesesQueCabem}`
          }
          aria-label="Mês do gráfico"
          aria-valuetext={
            visiveis
              ? `${nome}: recebeu ${formatarMoeda(escolhido.receitas)} e gastou ${formatarMoeda(escolhido.despesas)}`
              : `${nome}: valores escondidos`
          }
        >
          {meses.map(({ mes, receitas, despesas }, indice) => (
            <div
              key={mes}
              ref={indice === posicao ? colunaEscolhida : undefined}
              className={
                indice === posicao
                  ? `${styles.mes} ${styles.mesAtivo}`
                  : styles.mes
              }
              aria-hidden="true"
            >
              <svg
                className={styles.barras}
                viewBox={`0 0 ${LARGURA_DO_MES} ${ALTURA}`}
                preserveAspectRatio="none"
              >
                <rect
                  className={styles.barraRecebeu}
                  x="1.5"
                  y={ALTURA - altura(receitas)}
                  width={LARGURA_DA_BARRA}
                  height={altura(receitas)}
                />
                <rect
                  className={styles.barraGastou}
                  x="10.5"
                  y={ALTURA - altura(despesas)}
                  width={LARGURA_DA_BARRA}
                  height={altura(despesas)}
                />
              </svg>
              <span className={styles.letra}>{formatarMes(mes).charAt(0)}</span>
              {maisDeUmAno && (
                <span className={styles.anoDoMes}>
                  {(indice === 0 || mes.endsWith('-01')) && mes.slice(0, 4)}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      <details className={mesStyles.diaADia}>
        <summary>Ver os valores de cada mês</summary>
        <table className={mesStyles.tabelaDoGrafico}>
          <caption className={mesStyles.somenteParaLeitor}>
            Quanto recebeu e gastou em cada mês
          </caption>
          <thead>
            <tr>
              <th scope="col">Mês</th>
              <th scope="col">Recebeu</th>
              <th scope="col">Gastou</th>
            </tr>
          </thead>
          <tbody>
            {meses.map(({ mes, receitas, despesas }) => (
              <tr key={mes}>
                <th scope="row">
                  {mes.slice(5)}/{mes.slice(0, 4)}
                </th>
                <td>
                  <Valor valor={receitas} />
                </td>
                <td>
                  <Valor valor={despesas} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}
