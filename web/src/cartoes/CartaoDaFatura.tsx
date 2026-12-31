import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  buscarFatura,
  desfazerPagamentoDaFatura,
  pagarFatura,
} from '../api/cartoes.ts'
import type { Fatura } from '../api/tipos.ts'
import formulario from '../componentes/Formulario.module.css'
import { hoje as calcularHoje } from '../formatacao/datas.ts'
import lancamento from '../lancamento/Lancamento.module.css'
import mes from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import { mensagemDoErro } from './conexao.ts'
import styles from './Fatura.module.css'
import { datasDaFatura, explicarFatura, NOME_DA_SITUACAO } from './faturas.ts'

const CLASSE_DA_SITUACAO: Record<Fatura['situacao'], string> = {
  FUTURA: styles.neutra,
  ABERTA: styles.neutra,
  FECHADA: styles.fechada,
  ATRASADA: styles.atrasada,
  PAGA: styles.paga,
}

type Props = {
  fatura: Fatura
  /** Sem internet, dá para ver, mas não para marcar nem desfazer (#411). */
  soParaVer: boolean
  /** A fatura como ficou depois de marcar como paga ou de desfazer. */
  aoMudar: (fatura: Fatura) => void
}

/**
 * O resumo da fatura (#408, protótipo 8 do M12): datas, total, situação e "Marcar como paga". Marcar é um
 * toque só, sem confirmação, porque não muda nenhum saldo e dá para desfazer no mesmo lugar.
 */
export function CartaoDaFatura({ fatura, soParaVer, aoMudar }: Props) {
  const { visiveis, alternar } = useValoresVisiveis()
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const hoje = calcularHoje()
  const Olho = visiveis ? Eye : EyeOff

  const paga = fatura.situacao === 'PAGA'
  const paraPagar =
    (fatura.situacao === 'FECHADA' || fatura.situacao === 'ATRASADA') &&
    fatura.compras.length > 0

  async function enviar(pedido: () => Promise<void>) {
    setErro(null)
    setEnviando(true)
    try {
      await pedido()
    } catch (falha) {
      setErro(mensagemDoErro(falha))
    } finally {
      setEnviando(false)
    }
  }

  // O botão tocado dá lugar a outro ("Marcar como paga" vira "Desfazer pagamento"). O foco vai para o que
  // entrou, para quem usa o teclado ou o leitor de tela não voltar ao começo da página.
  const botao = useRef<HTMLButtonElement>(null)
  const acabouDeMudar = useRef(false)
  useEffect(() => {
    if (acabouDeMudar.current && !enviando) {
      acabouDeMudar.current = false
      botao.current?.focus()
    }
  }, [fatura, enviando])
  function mudar(nova: Fatura) {
    acabouDeMudar.current = true
    aoMudar(nova)
  }

  const pagar = () =>
    enviar(async () =>
      mudar(await pagarFatura(fatura.cartaoId, fatura.mes, hoje)),
    )
  const desfazer = () =>
    enviar(async () => {
      await desfazerPagamentoDaFatura(fatura.cartaoId, fatura.mes)
      mudar(await buscarFatura(fatura.cartaoId, fatura.mes))
    })

  return (
    <section className={styles.resumo} aria-label="Resumo da fatura">
      <div className={styles.topoDoResumo}>
        <span className={styles.datas}>{datasDaFatura(fatura, hoje)}</span>
        <button
          type="button"
          className={mes.olho}
          aria-label="Esconder valores"
          aria-pressed={!visiveis}
          onClick={alternar}
        >
          <Olho size={20} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.linhaDoTotal}>
        <p className={styles.total}>
          <Valor valor={fatura.total} />
        </p>
        {/* `role="status"`: ao marcar ou desfazer, o leitor de tela ouve a situação nova. */}
        <span
          role="status"
          className={`${styles.situacao} ${CLASSE_DA_SITUACAO[fatura.situacao]}`}
        >
          {NOME_DA_SITUACAO[fatura.situacao]}
        </span>
      </div>

      {paga && fatura.mudouDepoisDePaga && fatura.totalPago !== null && (
        <p className={styles.mudou}>
          O total mudou depois do pagamento: era{' '}
          <Valor valor={fatura.totalPago} /> e agora é{' '}
          <Valor valor={fatura.total} />.
        </p>
      )}

      {!soParaVer && (paraPagar || (paga && fatura.mudouDepoisDePaga)) && (
        <button
          ref={paga ? undefined : botao}
          type="button"
          className={`${formulario.botaoPrincipal} ${styles.botao}`}
          disabled={enviando}
          onClick={() => void pagar()}
        >
          {paga ? 'Confirmar o total novo' : 'Marcar como paga'}
        </button>
      )}
      {!soParaVer && paga && (
        <button
          ref={botao}
          type="button"
          className={`${formulario.botaoSecundario} ${styles.botao}`}
          disabled={enviando}
          onClick={() => void desfazer()}
        >
          Desfazer pagamento
        </button>
      )}
      {erro && (
        <p className={lancamento.erroGeral} role="alert">
          {erro}
        </p>
      )}
      <p className={styles.explicacao}>{explicarFatura(fatura)}</p>
    </section>
  )
}
