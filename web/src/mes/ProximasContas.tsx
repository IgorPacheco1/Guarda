import { CircleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Vencimento } from '../api/tipos.ts'
import { Aviso } from '../componentes/Aviso.tsx'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { MENSAGEM_SEM_CONEXAO } from '../contas/conexao.ts'
import contas from '../contas/Contas.module.css'
import { FolhaDoVencimento } from '../contas/FolhaDoVencimento.tsx'
import { useAvisoDoPagamento } from '../contas/useAvisoDoPagamento.ts'
import { useVencimentos } from '../contas/useVencimentos.ts'
import {
  contasDoMes,
  proximoEmAberto,
  situacaoEmTexto,
} from '../contas/vencimentos.ts'
import {
  formatarMes,
  hoje as calcularHoje,
  periodoDoMes,
  type Mes,
} from '../formatacao/datas.ts'
import styles from './Mes.module.css'
import { Valor } from './Valor.tsx'

/** Quantas contas o cartão mostra; o resto fica no "Ver todas". */
const NO_CARTAO = 3

type Props = {
  mes: Mes
  /** Pagou ou desfez: o saldo, o resumo e a lista do Mês precisam ser buscados de novo. */
  aoMudar: () => void
}

/**
 * "Próximas contas" no Mês (#308): no mês atual, até 3 contas, as atrasadas primeiro, com o botão
 * de pagar ou receber ali mesmo; nos outros meses, as contas daquele mês. "Ver todas" abre as
 * Contas.
 *
 * Sem contas, o cartão não aparece. Se só ele falhar, o resto do Mês continua; sem internet ele
 * some quieto, porque as contas precisam de conexão e o Mês funciona sem ela.
 */
export function ProximasContas({ mes, aoMudar }: Props) {
  const hoje = calcularHoje()
  const periodo = useMemo(() => periodoDoMes(mes), [mes])
  const { estado, tentarDeNovo, recarregar } = useVencimentos(periodo)
  const [aberto, setAberto] = useState<Vencimento | null>(null)
  const { aviso, fecharAviso, pagou, desfez } = useAvisoDoPagamento(() => {
    recarregar()
    aoMudar()
  })
  const atual = mes === hoje.slice(0, 7)

  const avisoNaTela = aviso && <Aviso {...aviso} aoFechar={fecharAviso} />

  if (estado.situacao === 'carregando') return avisoNaTela
  if (estado.situacao === 'erro') {
    if (estado.mensagem === MENSAGEM_SEM_CONEXAO) return avisoNaTela
    return (
      <section className={styles.resumo} aria-labelledby="titulo-das-contas">
        <h2 id="titulo-das-contas" className={styles.tituloDoResumo}>
          {atual ? 'Próximas contas' : 'Contas do mês'}
        </h2>
        <div role="alert" className={contas.erroDasContas}>
          <p className={styles.mensagem}>{estado.mensagem}</p>
          <button
            type="button"
            className={styles.botaoSecundario}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
        {avisoNaTela}
      </section>
    )
  }

  const todas = contasDoMes(estado.vencimentos, mes, hoje)
  if (todas.length === 0) return avisoNaTela
  const mostradas = todas.slice(0, NO_CARTAO)
  const restantes = todas.length - mostradas.length
  const nomeDoMes = formatarMes(mes).split(' ')[0].toLowerCase()

  return (
    <section className={styles.resumo} aria-labelledby="titulo-das-contas">
      <div className={styles.topoDoResumo}>
        <h2 id="titulo-das-contas" className={styles.tituloDoResumo}>
          {atual ? 'Próximas contas' : `Contas de ${nomeDoMes}`}
        </h2>
        <Link
          to="/contas"
          state={{ voltarPara: `/mes?m=${mes}` }}
          className={contas.verTodas}
        >
          Ver todas
        </Link>
      </div>

      <ul className={contas.listaDoCartao}>
        {mostradas.map((vencimento, indice) => (
          <li key={`${vencimento.contaId}-${vencimento.vencimento}`}>
            <LinhaDoCartao
              vencimento={vencimento}
              hoje={hoje}
              destaque={indice === 0 && vencimento.situacao === 'ATRASADA'}
              aoPagar={() => setAberto(vencimento)}
            />
          </li>
        ))}
      </ul>

      {restantes > 0 && (
        <p className={styles.mensagem}>
          Mais {restantes} {restantes === 1 ? 'conta' : 'contas'}{' '}
          {atual ? 'até o fim do mês' : 'neste mês'}
        </p>
      )}

      {aberto && (
        <FolhaDoVencimento
          vencimento={aberto}
          proximo={proximoEmAberto(estado.vencimentos, aberto)}
          hoje={hoje}
          aoPagar={() => {
            setAberto(null)
            pagou(aberto)
          }}
          aoDesfazer={() => {
            setAberto(null)
            desfez()
          }}
          aoDesatualizar={recarregar}
          aoFechar={() => setAberto(null)}
        />
      )}
      {avisoNaTela}
    </section>
  )
}

function LinhaDoCartao({
  vencimento,
  hoje,
  destaque,
  aoPagar,
}: {
  vencimento: Vencimento
  hoje: string
  destaque: boolean
  aoPagar: () => void
}) {
  const { categoria } = vencimento
  const receita = categoria.tipo === 'RECEITA'
  const { texto, atrasada } = situacaoEmTexto(vencimento, hoje)
  const acao = receita ? 'Receber' : 'Pagar'

  return (
    <div className={contas.linhaDoCartao}>
      <IconeDaCategoria icone={categoria.icone} cor={categoria.cor} />
      <div className={styles.textos}>
        <span className={styles.categoria}>{vencimento.descricao}</span>
        <span
          className={
            atrasada
              ? `${contas.situacao} ${contas.situacaoAtrasada}`
              : vencimento.vencimento === hoje
                ? `${contas.situacao} ${contas.situacaoHoje}`
                : contas.situacao
          }
        >
          {atrasada && <CircleAlert size={14} aria-hidden="true" />}
          {texto}
        </span>
      </div>
      {/* Valor e botão um embaixo do outro: no celular estreito sobra espaço para o nome. */}
      <div className={contas.direitaDoCartao}>
        <span
          className={
            receita ? `${styles.valor} ${styles.receita}` : styles.valor
          }
        >
          <Valor valor={vencimento.valor} tipo={categoria.tipo} />
        </span>
        {vencimento.situacao !== 'PAGA' && (
          <button
            type="button"
            // O nome inclui a conta ("Pagar Aluguel"): com várias, "Pagar" sozinho não diz qual.
            aria-label={`${acao} ${vencimento.descricao}`}
            className={
              destaque ? contas.pagarComDestaque : contas.pagarDoCartao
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
