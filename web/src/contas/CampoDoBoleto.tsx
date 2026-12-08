import { ClipboardPaste } from 'lucide-react'
import { useState } from 'react'
import lancamento from '../lancamento/Lancamento.module.css'
import { lerBoleto, numerosDoCodigo, type BoletoLido } from './boleto.ts'
import styles from './Contas.module.css'

type Props = {
  hoje: string
  /** Chamado quando o código é lido sem erro, para o formulário preencher o que veio nele. */
  aoLer: (boleto: BoletoLido) => void
}

type Mensagem = { tipo: 'ok' | 'erro'; texto: string }

/** Os tamanhos de um código completo: código de barras (44) e as linhas digitáveis (47 e 48). */
const TAMANHOS_COMPLETOS = [44, 47, 48]

/**
 * "Tem o boleto? Cole o código" em Nova conta (#306): o código é lido no próprio aparelho e
 * preenche o valor e o vencimento. O código não é salvo nem enviado.
 *
 * Enquanto a pessoa digita, nada de erro: o código é lido quando fica completo, ao colar ou ao
 * sair do campo. Um código errado mostra o motivo e continua no campo, para ser corrigido.
 */
export function CampoDoBoleto({ hoje, aoLer }: Props) {
  const [codigo, setCodigo] = useState('')
  const [mensagem, setMensagem] = useState<Mensagem | null>(null)
  // O botão "Colar" só aparece onde o navegador deixa ler a área de transferência.
  const podeColar = typeof navigator.clipboard?.readText === 'function'

  function ler(texto: string, mesmoIncompleto: boolean) {
    const numeros = numerosDoCodigo(texto)
    if (numeros.length === 0) {
      setMensagem(null)
      return
    }
    const completo =
      TAMANHOS_COMPLETOS.includes(numeros.length) || numeros.length > 48
    if (!completo && !mesmoIncompleto) {
      setMensagem(null)
      return
    }
    const leitura = lerBoleto(texto, hoje)
    if (leitura.situacao === 'invalido') {
      setMensagem({ tipo: 'erro', texto: leitura.motivo })
      return
    }
    aoLer(leitura.boleto)
    setMensagem({ tipo: 'ok', texto: textoDoPreenchido(leitura.boleto) })
  }

  async function colar() {
    try {
      const texto = await navigator.clipboard.readText()
      setCodigo(texto)
      ler(texto, true)
    } catch {
      // A pessoa negou o acesso, ou o navegador não deixou: ainda dá para colar no campo.
      setMensagem({
        tipo: 'erro',
        texto: 'Não deu para colar por aqui. Toque no campo e cole o código.',
      })
    }
  }

  const erro = mensagem?.tipo === 'erro'
  return (
    <div className={styles.boleto}>
      <label htmlFor="boleto" className={lancamento.rotulo}>
        Tem o boleto? Cole o código (opcional)
      </label>
      <div className={styles.linhaDoBoleto}>
        <input
          id="boleto"
          className={`${lancamento.campo} ${styles.campoDoBoleto}`}
          inputMode="numeric"
          autoComplete="off"
          placeholder="Linha digitável"
          maxLength={80}
          value={codigo}
          onChange={(evento) => {
            setCodigo(evento.target.value)
            ler(evento.target.value, false)
          }}
          onBlur={() => ler(codigo, true)}
          onKeyDown={(evento) => {
            // Enter aqui lê o código, e não envia o formulário da conta.
            if (evento.key === 'Enter') {
              evento.preventDefault()
              ler(codigo, true)
            }
          }}
          aria-invalid={erro ? true : undefined}
          aria-describedby="mensagem-do-boleto"
        />
        {podeColar && (
          <button
            type="button"
            className={`${lancamento.botaoSecundario} ${styles.botaoColar}`}
            onClick={() => void colar()}
          >
            <ClipboardPaste aria-hidden="true" size={18} />
            Colar
          </button>
        )}
      </div>
      <p
        id="mensagem-do-boleto"
        className={erro ? lancamento.erroDoCampo : styles.dicaDoBoleto}
        aria-live="polite"
      >
        {mensagem?.texto ?? 'O valor e o vencimento são preenchidos sozinhos.'}
      </p>
    </div>
  )
}

/** O que o código preencheu, e o que ficou para a pessoa preencher. */
function textoDoPreenchido({ tipo, centavos, vencimento }: BoletoLido): string {
  if (centavos && vencimento) return 'Pronto: valor e vencimento preenchidos.'
  if (centavos) {
    return tipo === 'CONVENIO'
      ? 'Pronto: valor preenchido. Contas de luz, água e tributos não trazem o vencimento no código: escolha a data abaixo.'
      : 'Pronto: valor preenchido. Este boleto não tem vencimento: escolha a data abaixo.'
  }
  if (vencimento) {
    return 'Pronto: vencimento preenchido. Este boleto não traz o valor: digite abaixo.'
  }
  return 'O código está certo, mas não traz valor nem vencimento: preencha abaixo.'
}
