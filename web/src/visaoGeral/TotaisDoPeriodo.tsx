import { Eye, EyeOff } from 'lucide-react'
import type { ResumoMensal } from '../api/tipos.ts'
import { formatarMes, mesAtual } from '../formatacao/datas.ts'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import {
  mediaPorMes,
  mesMaisCaro,
  periodoPorExtenso,
  type OpcaoDePeriodo,
} from './periodos.ts'
import styles from './VisaoGeral.module.css'

/** Quanto sobrou (ou faltou), recebeu e gastou no período, a média por mês e o mês mais caro. */
export function TotaisDoPeriodo({
  opcao,
  resumo,
}: {
  opcao: OpcaoDePeriodo
  resumo: ResumoMensal
}) {
  const { visiveis, alternar } = useValoresVisiveis()
  const hoje = mesAtual()
  const media = mediaPorMes(resumo.meses, hoje)
  const maisCaro = mesMaisCaro(resumo.meses)
  const faltou = resumo.saldo < 0
  const Olho = visiveis ? Eye : EyeOff
  // Com os valores escondidos, "Faltou" já contaria o que a pessoa quis esconder.
  const rotulo = !visiveis ? 'Saldo' : faltou ? 'Faltou' : 'Sobrou'

  return (
    <section className={styles.cartao} aria-label="Totais do período">
      <div>
        <div className={styles.topoDosTotais}>
          <span className={styles.rotulo}>
            {rotulo} {periodoPorExtenso(opcao, resumo.meses)}
          </span>
          <button
            type="button"
            className={mesStyles.olho}
            aria-label="Esconder valores"
            aria-pressed={!visiveis}
            onClick={alternar}
          >
            <Olho size={20} aria-hidden="true" />
          </button>
        </div>
        <p className={styles.saldo}>
          <Valor valor={Math.abs(resumo.saldo)} />
        </p>
      </div>

      <dl className={styles.totais}>
        <div>
          <dt className={styles.rotulo}>Recebeu</dt>
          <dd className={styles.recebeu}>
            <Valor valor={resumo.receitas} />
          </dd>
        </div>
        <div>
          <dt className={styles.rotulo}>Gastou</dt>
          <dd>
            <Valor valor={resumo.despesas} />
          </dd>
        </div>
      </dl>

      {(media !== null || maisCaro) && (
        <p className={styles.frase}>
          {media !== null && (
            <>
              Você gasta{' '}
              <strong>
                <Valor valor={media} />
              </strong>{' '}
              por mês, em média, sem contar{' '}
              {formatarMes(hoje).split(' ')[0].toLowerCase()}, que ainda não
              acabou.{' '}
            </>
          )}
          {maisCaro && (
            <>
              O mês mais caro foi{' '}
              <strong>{formatarMes(maisCaro.mes).toLowerCase()}</strong>.
            </>
          )}
        </p>
      )}
    </section>
  )
}
