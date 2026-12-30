import { Minus, Plus } from 'lucide-react'
import { formatarData } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import lancamento from '../lancamento/Lancamento.module.css'
import styles from './Contas.module.css'
import {
  mesesValidos,
  MESES_MAXIMOS,
  MESES_MINIMOS,
  numeroDeParcelas,
} from './validacao.ts'
import { ultimoVencimento } from './vencimentos.ts'

/** Com quantos meses o campo começa: um ano é o mais comum (academia, curso). */
const MESES_PARA_COMECAR = '12'

type Props = {
  /** O texto do campo; `null` na conta sem data para acabar. */
  meses: string | null
  aoMudar: (meses: string | null) => void
  primeiroVencimento: string
  /** O valor de cada mês, em centavos. */
  centavos: number
  erro?: string
}

/**
 * "Por quanto tempo?" da conta de todo mês (#400): sem data para acabar, ou por alguns meses. Com um
 * fim, diz quando vence a última e quanto dá no total. Dá para escrever o número ou usar o − e o +.
 */
export function PorQuantoTempo({
  meses,
  aoMudar,
  primeiroVencimento,
  centavos,
  erro,
}: Props) {
  const quantos = meses === null ? null : mesesValidos(meses)

  function somar(passo: number) {
    const atual = numeroDeParcelas(meses ?? '') ?? MESES_MINIMOS - passo
    const novo = Math.min(Math.max(atual + passo, MESES_MINIMOS), MESES_MAXIMOS)
    aoMudar(String(novo))
  }

  return (
    <fieldset className={lancamento.grupo}>
      <legend className={lancamento.rotulo}>Por quanto tempo?</legend>
      <div className={styles.opcoesDaRepeticao}>
        <label className={styles.opcaoDaRepeticao}>
          <input
            type="radio"
            name="duracao"
            checked={meses === null}
            onChange={() => aoMudar(null)}
          />
          Sem fim
        </label>
        <label className={styles.opcaoDaRepeticao}>
          <input
            type="radio"
            name="duracao"
            checked={meses !== null}
            onChange={() => aoMudar(MESES_PARA_COMECAR)}
          />
          Alguns meses
        </label>
      </div>

      {meses !== null && (
        <div className={styles.contadorDeMeses}>
          <button
            type="button"
            className={styles.passo}
            aria-label="Um mês a menos"
            disabled={quantos === MESES_MINIMOS}
            onClick={() => somar(-1)}
          >
            <Minus size={20} aria-hidden="true" />
          </button>
          <input
            id="meses"
            className={`${lancamento.campo} ${styles.campoDosMeses}`}
            aria-label="Por quantos meses?"
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            value={meses}
            onChange={(evento) =>
              aoMudar(evento.target.value.replace(/\D/g, ''))
            }
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? 'erro-meses' : 'resumo-da-duracao'}
          />
          <span aria-hidden="true">meses</span>
          <button
            type="button"
            className={styles.passo}
            aria-label="Um mês a mais"
            disabled={quantos === MESES_MAXIMOS}
            onClick={() => somar(1)}
          >
            <Plus size={20} aria-hidden="true" />
          </button>
        </div>
      )}
      {erro && (
        <p id="erro-meses" className={lancamento.erroDoCampo}>
          {erro}
        </p>
      )}

      {/* `role="status"`: ao usar o − e o +, o leitor de tela ouve a data e o total novos. */}
      <p
        id="resumo-da-duracao"
        className={styles.resumoDaDuracao}
        role="status"
      >
        {meses === null
          ? 'Ela aparece todo mês, até você mudar ou excluir a conta.'
          : quantos !== null &&
            [
              primeiroVencimento &&
                `A última vence em ${formatarData(ultimoVencimento(primeiroVencimento, quantos))}.`,
              centavos > 0 &&
                `No total, ${formatarMoeda((centavos * quantos) / 100)}.`,
            ]
              .filter(Boolean)
              .join(' ')}
      </p>
    </fieldset>
  )
}
