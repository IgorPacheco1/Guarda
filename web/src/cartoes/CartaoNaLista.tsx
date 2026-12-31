import { Pencil } from 'lucide-react'
import { Link } from 'react-router'
import type { Cartao } from '../api/tipos.ts'
import { classeDaCor } from '../categorias/corDaCategoria.ts'
import mes from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import styles from './Cartoes.module.css'
import { textoDaFatura } from './faturas.ts'

/**
 * Um cartão na lista (#406): o apelido na cor dele, a fatura que falta pagar (ou, sem nenhuma, a
 * aberta) e quanto do limite já foi usado. Tocar em qualquer parte dele abre a fatura (#408).
 */
export function CartaoNaLista({
  cartao,
  hoje,
  soParaVer = false,
}: {
  cartao: Cartao
  hoje: string
  /** Sem internet (#411): sem o lápis. */
  soParaVer?: boolean
}) {
  const { faturaAPagar, faturaAberta } = cartao
  const principal = faturaAPagar ?? faturaAberta
  const titulo = `cartao-${cartao.id}`
  const { visiveis } = useValoresVisiveis()

  return (
    <li>
      <article
        className={`${styles.cartao} ${classeDaCor(cartao.cor)}`}
        aria-labelledby={titulo}
      >
        <header className={styles.topoDoCartao}>
          <h2 id={titulo} className={styles.apelido}>
            {/* O link cobre o cartão inteiro (CSS), e o lápis fica por cima dele. */}
            <Link
              to={`/cartoes/${cartao.id}`}
              state={{ esconderValores: !visiveis }}
              className={styles.abrir}
            >
              {cartao.apelido}
            </Link>
          </h2>
          {!soParaVer && (
            <Link
              to={`/cartoes/${cartao.id}/editar`}
              className={styles.editar}
              aria-label={`Editar ${cartao.apelido}`}
            >
              <Pencil size={18} aria-hidden="true" />
            </Link>
          )}
        </header>
        <div className={styles.corpoDoCartao}>
          <dl className={styles.faturas}>
            <div>
              <dt
                className={
                  principal.situacao === 'ATRASADA'
                    ? styles.atrasada
                    : principal.situacao === 'FECHADA'
                      ? styles.fechada
                      : undefined
                }
              >
                {textoDaFatura(principal, hoje)}
              </dt>
              <dd className={styles.totalDaFatura}>
                <Valor valor={principal.total} />
              </dd>
            </div>
            {faturaAPagar && (
              <div className={styles.proxima}>
                <dt>Próxima, até agora</dt>
                <dd>
                  <Valor valor={faturaAberta.total} />
                </dd>
              </div>
            )}
          </dl>
          {cartao.limite !== null && (
            <LimiteUsado usado={cartao.limiteUsado} limite={cartao.limite} />
          )}
        </div>
      </article>
    </li>
  )
}

function LimiteUsado({ usado, limite }: { usado: number; limite: number }) {
  const { visiveis } = useValoresVisiveis()
  const passou = usado > limite
  return (
    <div className={styles.limite}>
      {/* Com os valores escondidos, a barra também contaria quanto foi usado. */}
      {visiveis && (
        <svg className={mes.trilho} aria-hidden="true">
          <rect
            className={mes.barra}
            width={`${Math.min((usado / limite) * 100, 100)}%`}
            height="100%"
            rx="4"
          />
        </svg>
      )}
      <p>
        Usou <Valor valor={usado} /> de <Valor valor={limite} /> do limite
        {visiveis && passou && ': passou do limite'}
      </p>
    </div>
  )
}
