import { CircleAlert } from 'lucide-react'
import type { Vencimento } from '../api/tipos.ts'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import mes from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import estilos from './Contas.module.css'
import { situacaoEmTexto } from './vencimentos.ts'

/**
 * Uma conta com o botão de pagar ou receber ali mesmo (#308): no cartão do Mês e no dia escolhido
 * do calendário das Contas (#309). A atrasada tem ícone e texto, não só a cor; a já paga mostra
 * quando foi paga e não tem botão. Sem `aoPagar` (sem internet, #336), também não tem botão.
 */
export function LinhaComPagar({
  vencimento,
  hoje,
  destaque,
  aoPagar,
}: {
  vencimento: Vencimento
  hoje: string
  destaque: boolean
  aoPagar?: () => void
}) {
  const { categoria } = vencimento
  const receita = categoria.tipo === 'RECEITA'
  const { texto, atrasada } = situacaoEmTexto(vencimento, hoje)
  const acao = receita ? 'Receber' : 'Pagar'

  return (
    <div className={estilos.linhaDoCartao}>
      <IconeDaCategoria icone={categoria.icone} cor={categoria.cor} />
      <div className={mes.textos}>
        <span className={mes.categoria}>{vencimento.descricao}</span>
        <span
          className={
            atrasada
              ? `${estilos.situacao} ${estilos.situacaoAtrasada}`
              : vencimento.vencimento === hoje
                ? `${estilos.situacao} ${estilos.situacaoHoje}`
                : estilos.situacao
          }
        >
          {atrasada && <CircleAlert size={14} aria-hidden="true" />}
          {texto}
        </span>
      </div>
      {/* Valor e botão um embaixo do outro: no celular estreito sobra espaço para o nome. */}
      <div className={estilos.direitaDoCartao}>
        <span className={receita ? `${mes.valor} ${mes.receita}` : mes.valor}>
          <Valor valor={vencimento.valor} tipo={categoria.tipo} />
        </span>
        {vencimento.situacao !== 'PAGA' && aoPagar && (
          <button
            type="button"
            // O nome inclui a conta ("Pagar Aluguel"): com várias, "Pagar" sozinho não diz qual.
            aria-label={`${acao} ${vencimento.descricao}`}
            className={
              destaque ? estilos.pagarComDestaque : estilos.pagarDoCartao
            }
            onClick={aoPagar}
          >
            {acao}
          </button>
        )}
      </div>
    </div>
  )
}
