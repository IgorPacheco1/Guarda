import type { Ref } from 'react'
import { cursorNoFim } from './cursorNoFim.ts'
import styles from './Lancamento.module.css'
import { digitosDoCampo, formatarDigitos } from './valor.ts'

type Props = {
  digitos: string
  aoMudar: (digitos: string) => void
  erro?: string
  ref?: Ref<HTMLInputElement>
  /** O rótulo do campo ("Valor" se não vier; "Valor pago" na folha de pagar, #307). */
  rotulo?: string
  /** Uma dica embaixo do campo, lida junto pelo leitor de tela ("Previsto: R$ 99,90..."). */
  dica?: string
}

/**
 * Valor no estilo caixa registradora: o teclado numérico abre e os dígitos entram pela
 * direita (ver valor.ts). O campo mostra o valor formatado, e o estado guarda só os dígitos.
 */
export function CampoValor({
  digitos,
  aoMudar,
  erro,
  ref,
  rotulo = 'Valor',
  dica,
}: Props) {
  const descricoes = [dica && 'dica-valor', erro && 'erro-valor']
    .filter(Boolean)
    .join(' ')
  return (
    <div className={styles.grupo}>
      <label htmlFor="valor" className={styles.rotulo}>
        {rotulo}
      </label>
      <div className={styles.linhaDoValor}>
        <span className={styles.moeda} aria-hidden="true">
          R$
        </span>
        <input
          ref={ref}
          id="valor"
          className={styles.campoDoValor}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
          value={formatarDigitos(digitos)}
          onChange={(evento) =>
            aoMudar(digitosDoCampo(evento.target.value, digitos))
          }
          onSelect={cursorNoFim}
          onFocus={cursorNoFim}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricoes || undefined}
        />
      </div>
      {dica && (
        <p id="dica-valor" className={styles.mensagem}>
          {dica}
        </p>
      )}
      {erro && (
        <p id="erro-valor" className={styles.erroDoCampo}>
          {erro}
        </p>
      )}
    </div>
  )
}
