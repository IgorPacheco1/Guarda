import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Vencimento } from '../api/tipos.ts'
import { Aviso } from '../componentes/Aviso.tsx'
import { MENSAGEM_SEM_CONEXAO } from '../contas/conexao.ts'
import contas from '../contas/Contas.module.css'
import { FolhaDoVencimento } from '../contas/FolhaDoVencimento.tsx'
import { LinhaComPagar } from '../contas/LinhaComPagar.tsx'
import { useAvisoDoPagamento } from '../contas/useAvisoDoPagamento.ts'
import { useVencimentos } from '../contas/useVencimentos.ts'
import { contasDoMes, proximoEmAberto } from '../contas/vencimentos.ts'
import {
  formatarMes,
  hoje as calcularHoje,
  periodoDoMes,
  type Mes,
} from '../formatacao/datas.ts'
import styles from './Mes.module.css'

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
 * As faturas dos cartões aparecem entre as contas (#409), com "Ver fatura" no lugar de "Pagar".
 *
 * Sem contas, o cartão não aparece. Se só ele falhar, o resto do Mês continua. Sem internet, as
 * contas vêm da cópia do aparelho, sem o botão de pagar (#336); sem cópia, o cartão some quieto.
 */
export function ProximasContas({ mes, aoMudar }: Props) {
  const hoje = calcularHoje()
  const periodo = useMemo(() => periodoDoMes(mes), [mes])
  // Sem internet, o cartão vem da cópia do aparelho, sem o botão de pagar (#336).
  const { estado, tentarDeNovo, recarregar } = useVencimentos(periodo, {
    usarCopia: true,
    comFaturas: true,
  })
  // A conexão voltou: busca na API, e o botão de pagar e as faturas voltam (#409).
  useEffect(() => {
    window.addEventListener('online', recarregar)
    return () => window.removeEventListener('online', recarregar)
  }, [recarregar])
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
            <LinhaComPagar
              vencimento={vencimento}
              hoje={hoje}
              destaque={indice === 0 && vencimento.situacao === 'ATRASADA'}
              aoPagar={estado.daCopia ? undefined : () => setAberto(vencimento)}
            />
          </li>
        ))}
      </ul>

      {estado.daCopia && (
        <p className={styles.mensagem}>Para pagar, conecte-se à internet.</p>
      )}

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
