import type { Cartao } from '../api/tipos.ts'
import { classeDaCor } from '../categorias/corDaCategoria.ts'
import lancamento from '../lancamento/Lancamento.module.css'
import styles from './Compra.module.css'

type Props = {
  titulo: string
  cartoes: Pick<Cartao, 'id' | 'apelido' | 'cor'>[]
  /** O id do cartão, ou `null` para fora do cartão. */
  escolhido: string | null
  aoEscolher: (cartaoId: string | null) => void
  /** O nome da opção fora do cartão. Sem ele, só os cartões aparecem (na edição da compra). */
  semCartao?: string
  erro?: string
}

/** "Como você pagou?" (#407, protótipo 7 do M12): uma opção por linha, com a cor de cada cartão. */
export function EscolhaDoCartao({
  titulo,
  cartoes,
  escolhido,
  aoEscolher,
  semCartao,
  erro,
}: Props) {
  const opcoes = [
    ...(semCartao ? [{ id: null, apelido: semCartao, cor: 'menta' }] : []),
    ...cartoes,
  ]
  return (
    <fieldset
      className={lancamento.grupo}
      aria-describedby={erro ? 'erro-cartao' : undefined}
    >
      <legend className={lancamento.rotulo}>{titulo}</legend>
      <div className={styles.formas}>
        {opcoes.map((opcao) => (
          <button
            key={opcao.id ?? 'sem-cartao'}
            type="button"
            className={`${styles.forma} ${classeDaCor(opcao.cor)}`}
            aria-pressed={escolhido === opcao.id}
            onClick={() => aoEscolher(opcao.id)}
          >
            <span className={styles.amostra} aria-hidden="true" />
            <span className={styles.nomeDaForma}>{opcao.apelido}</span>
          </button>
        ))}
      </div>
      {erro && (
        <p id="erro-cartao" className={lancamento.erroDoCampo}>
          {erro}
        </p>
      )}
    </fieldset>
  )
}
