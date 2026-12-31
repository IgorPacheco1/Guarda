import { useId } from 'react'
import type { FaturaDoArquivo } from '../api/importacao.ts'
import type { Cartao } from '../api/tipos.ts'
import { vencimentoDaFatura } from '../cartoes/ciclo.ts'
import { EscolhaDoCartao } from '../cartoes/EscolhaDoCartao.tsx'
import { diaEMes } from '../cartoes/faturas.ts'
import formulario from '../componentes/Formulario.module.css'
import { formatarMes } from '../formatacao/datas.ts'
import { faturasParaImportar, faturaSugerida } from './destino.ts'
import styles from './Importacao.module.css'

/**
 * "De onde é o arquivo?" (#410): da conta ou da fatura de um cartão e, nela, de que mês. Vem antes do
 * arquivo porque a prévia compara cada linha com as compras do cartão. Só aparece para quem tem cartão.
 */
export function EscolhaDoDestino({
  cartoes,
  escolhido,
  aoEscolher,
}: {
  cartoes: Cartao[]
  escolhido: FaturaDoArquivo | null
  aoEscolher: (destino: FaturaDoArquivo | null) => void
}) {
  const id = useId()
  const cartao = cartoes.find((c) => c.id === escolhido?.cartaoId)
  return (
    <div className={styles.destino}>
      <EscolhaDoCartao
        titulo="De onde é o arquivo?"
        semCartao="Conta do banco"
        cartoes={cartoes}
        escolhido={cartao?.id ?? null}
        aoEscolher={(cartaoId) => {
          const novo = cartoes.find((c) => c.id === cartaoId)
          aoEscolher(
            novo ? { cartaoId: novo.id, fatura: faturaSugerida(novo) } : null,
          )
        }}
      />
      {cartao && escolhido && (
        <div className={formulario.campoComRotulo}>
          <label htmlFor={id} className={formulario.rotulo}>
            Qual fatura?
          </label>
          <select
            id={id}
            className={formulario.campo}
            value={escolhido.fatura}
            onChange={(evento) =>
              aoEscolher({ ...escolhido, fatura: evento.target.value })
            }
          >
            {[...new Set([escolhido.fatura, ...faturasParaImportar(cartao)])]
              .sort((a, b) => b.localeCompare(a))
              .map((mes) => (
                <option key={mes} value={mes}>
                  {formatarMes(mes)} (vence{' '}
                  {diaEMes(vencimentoDaFatura(cartao, mes))})
                </option>
              ))}
          </select>
        </div>
      )}
    </div>
  )
}
