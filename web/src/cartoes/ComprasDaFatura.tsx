import { Link, useLocation } from 'react-router'
import type { CompraDaFatura } from '../api/tipos.ts'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import mes from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import styles from './Fatura.module.css'
import { diaEMes } from './faturas.ts'

/** As compras de uma fatura (#408), com a cara da lista do Mês. Tocar abre o lançamento. */
export function ComprasDaFatura({ compras }: { compras: CompraDaFatura[] }) {
  const { pathname, search } = useLocation()
  return (
    <section className={styles.compras} aria-labelledby="titulo-das-compras">
      <h2 id="titulo-das-compras" className={styles.tituloDasCompras}>
        Compras
      </h2>
      {compras.length === 0 ? (
        <p className={mes.mensagem}>Nenhuma compra nesta fatura.</p>
      ) : (
        <ul className={mes.lista}>
          {compras.map((compra) => {
            const estorno = compra.categoria.tipo === 'RECEITA'
            return (
              <li key={compra.lancamentoId}>
                <Link
                  to={`/lancamentos/${compra.lancamentoId}`}
                  state={{ voltarPara: pathname + search }}
                  className={mes.item}
                >
                  <div className={mes.inicioDoItem}>
                    <IconeDaCategoria
                      icone={compra.categoria.icone}
                      cor={compra.categoria.cor}
                    />
                    <div className={mes.textos}>
                      <span className={mes.categoria}>
                        {compra.descricao ?? compra.categoria.nome}
                      </span>
                      <span className={mes.descricao}>
                        {[
                          diaEMes(compra.data),
                          estorno && 'Estorno',
                          compra.totalDeParcelas > 1 &&
                            `Parcela ${compra.parcela} de ${compra.totalDeParcelas}`,
                          compra.descricao && compra.categoria.nome,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  </div>
                  <span
                    className={
                      estorno ? `${mes.valor} ${mes.receita}` : mes.valor
                    }
                  >
                    {/* Na fatura, a compra soma e o estorno tira: o sinal é o do total da fatura. */}
                    {estorno ? (
                      <Valor valor={compra.valor} tipo="DESPESA" />
                    ) : (
                      <Valor valor={compra.valor} />
                    )}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
