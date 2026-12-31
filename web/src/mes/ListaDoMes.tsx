import { Clock } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import type { Transacao } from '../api/tipos.ts'
import { MarcaDoCartao } from '../cartoes/MarcaDoCartao.tsx'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { formatarDiaDaLista } from '../formatacao/datas.ts'
import { agruparPorDia } from './agrupamento.ts'
import type { LancamentoPendente } from './pendentes.ts'
import styles from './Mes.module.css'
import { Valor } from './Valor.tsx'

/**
 * Transações agrupadas por dia, da mais recente para a mais antiga. Usada na tela do mês e nos
 * resultados da busca (#94).
 *
 * Cada item é um link para editar o lançamento (#101). O link leva junto o endereço atual
 * (`voltarPara`), para a tela de edição voltar ao mesmo mês ou à mesma busca depois de salvar.
 *
 * `pendentes` (#337): os lançamentos guardados no aparelho que ainda não chegaram ao servidor.
 * Aparecem no dia deles, com o relógio tracejado e "Aguardando envio", sem link (ainda não dá
 * para editar o que o servidor não tem).
 */
export function ListaDoMes({
  transacoes,
  pendentes = [],
}: {
  transacoes: Transacao[]
  pendentes?: LancamentoPendente[]
}) {
  const { pathname, search } = useLocation()
  const voltarPara = pathname + search

  return (
    <div className={styles.dias}>
      {agruparPorDia(transacoes, pendentes).map((dia) => (
        <section key={dia.data} className={styles.dia}>
          <h2 className={styles.tituloDoDia}>{formatarDiaDaLista(dia.data)}</h2>
          <ul className={styles.lista}>
            {dia.pendentes.map((pendente) => (
              <li key={pendente.id}>
                <ItemPendente pendente={pendente} />
              </li>
            ))}
            {dia.transacoes.map((transacao) => (
              <li key={transacao.id}>
                <Link
                  to={`/lancamentos/${transacao.id}`}
                  state={{ voltarPara }}
                  className={styles.item}
                >
                  <div className={styles.inicioDoItem}>
                    <IconeDaCategoria
                      icone={transacao.categoria.icone}
                      cor={transacao.categoria.cor}
                    />
                    <div className={styles.textos}>
                      <span className={styles.categoria}>
                        {transacao.categoria.nome}
                      </span>
                      {transacao.descricao && (
                        <span className={styles.descricao}>
                          {transacao.descricao}
                        </span>
                      )}
                      {transacao.cartao && (
                        <MarcaDoCartao cartao={transacao.cartao} />
                      )}
                    </div>
                  </div>
                  <span
                    className={
                      transacao.categoria.tipo === 'RECEITA'
                        ? `${styles.valor} ${styles.receita}`
                        : styles.valor
                    }
                  >
                    <Valor
                      valor={transacao.valor}
                      tipo={transacao.categoria.tipo}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** Um lançamento aguardando envio (#337, protótipo "Mês sem internet"). */
function ItemPendente({ pendente }: { pendente: LancamentoPendente }) {
  const { categoria } = pendente
  const receita = categoria?.tipo === 'RECEITA'
  return (
    <div className={styles.itemPendente}>
      <div className={styles.inicioDoItem}>
        <span className={styles.iconePendente} aria-hidden="true">
          <Clock size={18} />
        </span>
        <div className={styles.textos}>
          <span className={styles.categoria}>
            {pendente.descricao ?? categoria?.nome ?? 'Lançamento'}
          </span>
          {pendente.cartao && <MarcaDoCartao cartao={pendente.cartao} />}
          <span className={styles.aguardando}>Aguardando envio</span>
        </div>
      </div>
      <span className={styles.valorPendente}>
        <Valor valor={pendente.valor} tipo={receita ? 'RECEITA' : 'DESPESA'} />
      </span>
    </div>
  )
}
