import {
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { Link } from 'react-router'
import type { GastoDoDia } from '../api/tipos.ts'
import {
  formatarData,
  formatarDiaDaLista,
  hoje as calcularHoje,
  type Mes,
} from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import {
  diaDeMaiorGasto,
  diaNaPosicao,
  diaNoEixo,
  diaPelaTecla,
  mediaDiaria,
} from './gastoPorDia.ts'
import styles from './Mes.module.css'
import type { GastoPorDiaDoMes } from './useGastoPorDia.ts'
import { Valor } from './Valor.tsx'
import { useValoresVisiveis } from './valoresVisiveis.ts'

/** Cada dia ocupa 10 unidades de largura no desenho; a barra, 7 delas (sobra o espaço entre elas). */
const LARGURA_DO_DIA = 10
const LARGURA_DA_BARRA = 7
/** Altura do desenho. A barra mais alta usa 90, para não encostar no topo. */
const ALTURA = 100
const ALTURA_MAXIMA_DA_BARRA = 90

type Props = {
  mes: Mes
  dados: GastoPorDiaDoMes
  aoTentarDeNovo: () => void
}

/**
 * Gasto por dia do mês (#189): uma barra por dia, uma linha tracejada na média diária e, em cima,
 * o dia escolhido com o valor e o link para os lançamentos dele (#397).
 *
 * O desenho é um SVG feito à mão, sem biblioteca de gráficos: são só retângulos com x, y, largura
 * e altura calculados aqui. Medidas vão como atributos do SVG, e não como `style`, para o app
 * continuar aceitando uma CSP estrita.
 *
 * "Ver dia a dia" abre uma tabela com todos os valores, para quem prefere ler a percorrer.
 */
export function GastoPorDia({ mes, dados, aoTentarDeNovo }: Props) {
  return (
    <section
      className={styles.gastoPorDia}
      aria-labelledby="titulo-gasto-por-dia"
    >
      <h2 id="titulo-gasto-por-dia" className={styles.tituloDoResumo}>
        Gasto por dia
      </h2>

      {dados.situacao === 'carregando' && (
        <p className={styles.mensagem} role="status">
          Carregando gasto por dia…
        </p>
      )}

      {dados.situacao === 'erro' && (
        <div className={styles.vazio} role="alert">
          <p className={styles.mensagem}>{dados.mensagem}</p>
          <button
            type="button"
            className={styles.botaoSecundario}
            onClick={aoTentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {dados.situacao === 'pronto' && (
        <Grafico
          key={mes}
          mes={mes}
          dias={dados.resumo.dias}
          total={dados.resumo.total}
        />
      )}
    </section>
  )
}

function Grafico({
  mes,
  dias,
  total,
}: {
  mes: Mes
  dias: GastoDoDia[]
  total: number
}) {
  const hoje = calcularHoje()
  const maior = diaDeMaiorGasto(dias)
  // Só o que a pessoa escolheu. Sem escolha, vale hoje ou, nos outros meses, o dia de maior gasto.
  const [escolhido, setEscolhido] = useState<string | null>(null)
  if (!maior) {
    return <p className={styles.mensagem}>Nenhuma despesa neste mês.</p>
  }
  const media = mediaDiaria(total, dias.length, mes, hoje)
  const posicaoDe = (data: string | null) =>
    dias.findIndex((dia) => dia.data === data)
  const posicao = [escolhido, hoje, maior.data]
    .map(posicaoDe)
    .find((encontrada) => encontrada >= 0)!
  const dia = dias[posicao]

  return (
    <>
      {media !== null && (
        <p className={styles.mediaDoGrafico}>
          <span className={styles.amostraDaMedia} aria-hidden="true" />
          <span>
            Média de <Valor valor={media} /> por dia
          </span>
        </p>
      )}

      <div className={styles.diaEscolhido}>
        <span className={styles.nomeDoDia}>{nomeDoDia(dia.data)}</span>
        <div className={styles.linhaDoDia}>
          <span className={styles.valorDoDia}>
            {dia.total > 0 ? <Valor valor={dia.total} /> : 'Sem gastos'}
          </span>
          {dia.total > 0 && (
            <Link
              className={styles.linkDoDia}
              to={`/buscar?tipo=DESPESA&de=${dia.data}&ate=${dia.data}`}
              aria-label={`Ver lançamentos de ${formatarData(dia.data)}`}
            >
              Ver lançamentos
            </Link>
          )}
        </div>
      </div>

      <Barras
        dias={dias}
        posicao={posicao}
        maior={maior.total}
        media={media}
        aoEscolher={(nova) => setEscolhido(dias[nova].data)}
      />

      <p className={styles.resumoDoGrafico}>
        O dia com mais gasto foi {formatarData(maior.data).slice(0, 5)}, com{' '}
        <Valor valor={maior.total} />.
      </p>

      <details className={styles.diaADia}>
        <summary>Ver dia a dia</summary>
        <table className={styles.tabelaDoGrafico}>
          <caption className={styles.somenteParaLeitor}>
            Gasto de cada dia do mês
          </caption>
          <thead>
            <tr>
              <th scope="col">Dia</th>
              <th scope="col">Gasto</th>
            </tr>
          </thead>
          <tbody>
            {dias.map((dia) => (
              <tr key={dia.data}>
                <th scope="row">
                  {formatarData(dia.data).slice(0, 5)}
                  {dia.data === hoje && ' (hoje)'}
                </th>
                <td>
                  <Valor valor={dia.total} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}

/** "Quarta, 23 de dezembro"; hoje e ontem levam a data junto: "Hoje, 05/11". */
function nomeDoDia(data: string): string {
  const nome = formatarDiaDaLista(data)
  return nome.includes(',')
    ? nome
    : `${nome}, ${formatarData(data).slice(0, 5)}`
}

/**
 * As barras e a escolha do dia (#397). Para o teclado e o leitor de tela, é um controle deslizante
 * (`slider`) que anda de dia em dia e lê o dia e o valor.
 *
 * No toque, quem escolhe é o clique (soltar o dedo) ou arrastar de lado. Encostar para rolar a
 * página não muda o dia: o `touch-action: pan-y` do estilo deixa a rolagem com o navegador.
 */
function Barras({
  dias,
  posicao,
  maior,
  media,
  aoEscolher,
}: {
  dias: GastoDoDia[]
  posicao: number
  maior: number
  media: number | null
  aoEscolher: (posicao: number) => void
}) {
  const { visiveis } = useValoresVisiveis()
  const inicio = useRef<{ x: number; y: number } | null>(null)
  const escala = ALTURA_MAXIMA_DA_BARRA / maior
  const largura = dias.length * LARGURA_DO_DIA
  const alturaDaMedia = media === null ? null : ALTURA - media * escala
  const dia = dias[posicao]
  const valorLido =
    dia.total === 0
      ? 'sem gastos'
      : visiveis
        ? formatarMoeda(dia.total)
        : 'valor escondido'

  function escolherEm(evento: MouseEvent<HTMLDivElement>) {
    const area = evento.currentTarget.getBoundingClientRect()
    aoEscolher(diaNaPosicao(evento.clientX, area, dias.length))
  }

  function aoMover(evento: PointerEvent<HTMLDivElement>) {
    if (!inicio.current) return
    const deLado = Math.abs(evento.clientX - inicio.current.x)
    const paraBaixo = Math.abs(evento.clientY - inicio.current.y)
    if (deLado > paraBaixo) escolherEm(evento)
  }

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    const nova = diaPelaTecla(evento.key, posicao, dias.length)
    if (nova === null) return
    evento.preventDefault() // senão a página rola junto
    aoEscolher(nova)
  }

  const soltar = () => {
    inicio.current = null
  }

  return (
    <div
      className={styles.areaDoGrafico}
      role="slider"
      tabIndex={0}
      aria-label="Dia do gráfico"
      aria-valuemin={1}
      aria-valuemax={dias.length}
      aria-valuenow={posicao + 1}
      aria-valuetext={`${nomeDoDia(dia.data)}: ${valorLido}`}
      onClick={escolherEm}
      onKeyDown={aoTeclar}
      onPointerDown={(evento) => {
        inicio.current = { x: evento.clientX, y: evento.clientY }
      }}
      onPointerMove={aoMover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onPointerLeave={soltar}
    >
      <svg
        className={styles.grafico}
        viewBox={`0 0 ${largura} ${ALTURA}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <rect
          className={styles.colunaEscolhida}
          x={posicao * LARGURA_DO_DIA}
          y="0"
          width={LARGURA_DO_DIA}
          height={ALTURA}
        />
        <line
          className={styles.linhaDeBase}
          x1="0"
          x2={largura}
          y1={ALTURA}
          y2={ALTURA}
          vectorEffect="non-scaling-stroke"
        />
        {dias.map((cada, indice) => {
          const altura = cada.total * escala
          return (
            <rect
              key={cada.data}
              className={
                indice === posicao ? styles.barraEscolhida : styles.barraDoDia
              }
              x={
                indice * LARGURA_DO_DIA +
                (LARGURA_DO_DIA - LARGURA_DA_BARRA) / 2
              }
              y={ALTURA - altura}
              width={LARGURA_DA_BARRA}
              height={altura}
              rx="1.5"
            />
          )
        })}
        {alturaDaMedia !== null && (
          <line
            className={styles.linhaDaMedia}
            x1="0"
            x2={largura}
            y1={alturaDaMedia}
            y2={alturaDaMedia}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <div className={styles.eixoDosDias} aria-hidden="true">
        {dias.map((cada, indice) => (
          <span key={cada.data}>
            {diaNoEixo(indice + 1, dias.length) && indice + 1}
          </span>
        ))}
      </div>
    </div>
  )
}
