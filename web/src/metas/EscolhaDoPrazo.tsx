import { formatarMes, type Mes } from '../formatacao/datas.ts'
import lancamento from '../lancamento/Lancamento.module.css'
import styles from './Metas.module.css'
import { OPCOES_DE_PRAZO, type OpcaoDePrazo } from './prazo.ts'

/** Até quantos anos à frente dá para escolher. */
const ANOS = 30

const MESES = Array.from({ length: 12 }, (_, i) => {
  const numero = String(i + 1).padStart(2, '0')
  return { numero, nome: formatarMes(`2000-${numero}`).split(' ')[0] }
})

type Outro = { mes: string; ano: string }

/**
 * "Até quando?" (#444): as escolhas de sempre num toque, ou um mês e um ano. O campo de mês do navegador
 * não existe em todos eles, por isso são duas listas. Embaixo, quanto guardar por mês, calculado na hora.
 */
export function EscolhaDoPrazo({
  opcao,
  aoEscolher,
  outro,
  aoMudarOutro,
  mesDeHoje,
  erro,
  conta,
}: {
  opcao: OpcaoDePrazo
  aoEscolher: (opcao: OpcaoDePrazo) => void
  outro: Outro
  aoMudarOutro: (outro: Outro) => void
  mesDeHoje: Mes
  erro?: string
  conta: string
}) {
  const esteAno = Number(mesDeHoje.slice(0, 4))
  // Um prazo que já venceu continua na lista, para dar para editar o resto da meta.
  const primeiro = outro.ano ? Math.min(Number(outro.ano), esteAno) : esteAno
  const anos = Array.from({ length: esteAno + ANOS - primeiro + 1 }, (_, i) =>
    String(primeiro + i),
  )
  const invalido = erro ? true : undefined

  return (
    <fieldset className={lancamento.grupo}>
      <legend className={lancamento.rotulo}>Até quando?</legend>
      <div className={lancamento.chips}>
        {OPCOES_DE_PRAZO.map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            className={lancamento.chip}
            aria-pressed={opcao === valor}
            onClick={() => aoEscolher(valor)}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {opcao === 'outro' && (
        <div className={styles.outroMes}>
          <select
            className={lancamento.campo}
            aria-label="Mês do prazo"
            value={outro.mes}
            onChange={(evento) =>
              aoMudarOutro({ ...outro, mes: evento.target.value })
            }
            aria-invalid={invalido}
            aria-describedby={erro ? 'erro-prazo' : undefined}
          >
            <option value="">Mês</option>
            {MESES.map(({ numero, nome }) => (
              <option key={numero} value={numero}>
                {nome}
              </option>
            ))}
          </select>
          <select
            className={lancamento.campo}
            aria-label="Ano do prazo"
            value={outro.ano}
            onChange={(evento) =>
              aoMudarOutro({ ...outro, ano: evento.target.value })
            }
            aria-invalid={invalido}
            aria-describedby={erro ? 'erro-prazo' : undefined}
          >
            <option value="">Ano</option>
            {anos.map((ano) => (
              <option key={ano} value={ano}>
                {ano}
              </option>
            ))}
          </select>
        </div>
      )}
      {erro && (
        <p id="erro-prazo" className={lancamento.erroDoCampo}>
          {erro}
        </p>
      )}
      <p className={styles.conta} role="status">
        {conta}
      </p>
    </fieldset>
  )
}
