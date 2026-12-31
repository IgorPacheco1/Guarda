import { CircleAlert } from 'lucide-react'
import type { PreviaDaImportacao } from '../api/tipos.ts'
import formulario from '../componentes/Formulario.module.css'
import { formatarMes } from '../formatacao/datas.ts'
import { outraFaturaPelasDatas, type Destino } from './destino.ts'
import styles from './Importacao.module.css'

/**
 * Na revisão (#410), quando o arquivo não combina com o que a pessoa escolheu: uma fatura entrando como
 * extrato da conta, ou as compras com datas de outra fatura. Só avisa; dá para seguir assim mesmo.
 */
export function AvisoDoDestino({
  previa,
  destino,
  temCartoes,
  aoTrocar,
}: {
  previa: PreviaDaImportacao
  destino: Destino | null
  temCartoes: boolean
  /** Volta para a escolha do cartão e do arquivo. */
  aoTrocar: () => void
}) {
  const outra =
    destino && outraFaturaPelasDatas(previa, destino.cartao, destino.fatura)
  const texto = outra
    ? `Pelas datas, esta parece ser a fatura de ${formatarMes(outra).toLowerCase()}. Confira antes de salvar.`
    : !destino && previa.deCartao && temCartoes
      ? 'Este arquivo é a fatura de um cartão. Escolha o cartão para as compras entrarem na fatura certa.'
      : null
  if (!texto) return null
  return (
    <div className={styles.avisoDoDestino} role="note">
      <CircleAlert size={20} aria-hidden="true" />
      <p>{texto}</p>
      <button
        type="button"
        className={formulario.botaoSecundario}
        onClick={aoTrocar}
      >
        {outra ? 'Trocar a fatura' : 'Escolher o cartão'}
      </button>
    </div>
  )
}
