import { Link } from 'react-router'
import type { Periodo, Resumo } from '../api/tipos.ts'
import { classeDaCor } from '../categorias/corDaCategoria.ts'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import type { Consulta } from './useConsulta.ts'
import styles from './VisaoGeral.module.css'

const formatoDoPercentual = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/** "Para onde foi o dinheiro" (#399): os gastos por categoria, cada um com o link para a Busca. */
export function CategoriasDoPeriodo({
  dados,
  aoTentarDeNovo,
}: {
  dados: Consulta<Resumo>
  aoTentarDeNovo: () => void
}) {
  return (
    <section className={styles.cartao} aria-labelledby="titulo-das-categorias">
      <h2 id="titulo-das-categorias" className={mesStyles.tituloDoResumo}>
        Para onde foi o dinheiro
      </h2>

      {dados.situacao === 'carregando' && (
        <p className={mesStyles.mensagem} role="status">
          Carregando categorias…
        </p>
      )}

      {dados.situacao === 'erro' && (
        <div className={mesStyles.vazio} role="alert">
          <p className={mesStyles.mensagem}>{dados.mensagem}</p>
          <button
            type="button"
            className={mesStyles.botaoSecundario}
            onClick={aoTentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {dados.situacao === 'pronto' &&
        (dados.resposta.despesas.categorias.length === 0 ? (
          <p className={mesStyles.mensagem}>Nenhuma despesa neste período.</p>
        ) : (
          <ul className={styles.categorias}>
            {dados.resposta.despesas.categorias.map((categoria) => (
              <li key={categoria.id}>
                <Link
                  className={`${styles.categoria} ${classeDaCor(categoria.cor)}`}
                  to={linkDaBusca(categoria.id, dados.resposta)}
                >
                  <IconeDaCategoria
                    icone={categoria.icone}
                    cor={categoria.cor}
                    tamanho="pequeno"
                  />
                  <span className={styles.nomeDaCategoria}>
                    {categoria.nome}{' '}
                    <span className={styles.parteDaCategoria}>
                      {formatoDoPercentual.format(categoria.percentual)}%
                    </span>
                  </span>
                  <span className={styles.valorDaCategoria}>
                    <Valor valor={categoria.total} />
                  </span>
                  <svg className={mesStyles.trilho} aria-hidden="true">
                    <rect
                      className={mesStyles.barra}
                      width={`${Math.max(Math.min(categoria.percentual, 100), 1)}%`}
                      height="100%"
                      rx="4"
                    />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}

function linkDaBusca(categoriaId: string, { de, ate }: Periodo): string {
  return `/buscar?${new URLSearchParams({ categoriaId, de, ate })}`
}
