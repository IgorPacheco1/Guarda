import { PiggyBank, Plus } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { listarMetas } from '../api/metas.ts'
import type { Meta } from '../api/tipos.ts'
import { TelaVazia } from '../componentes/TelaVazia.tsx'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import planejar from '../planejar/Planejar.module.css'
import { useConsulta } from '../visaoGeral/useConsulta.ts'
import { AnelDaMeta } from './AnelDaMeta.tsx'
import styles from './Metas.module.css'
import { RitmoDaMeta } from './RitmoDaMeta.tsx'

const MENSAGEM = 'Não foi possível carregar as metas.'

/**
 * As metas em Planejar (#444, protótipo 1 do M13): quanto já foi guardado em cada uma e o ritmo. Tocar
 * abre a meta. As arquivadas ficam recolhidas no fim.
 */
export function MetasNoPlanejar() {
  const { dados, tentarDeNovo } = useConsulta(listarMetas, MENSAGEM)
  const metas = dados.situacao === 'pronto' ? dados.resposta : []
  const emUso = metas.filter((meta) => !meta.arquivada)
  const arquivadas = metas.filter((meta) => meta.arquivada)

  useEffect(() => {
    window.addEventListener('online', tentarDeNovo)
    return () => window.removeEventListener('online', tentarDeNovo)
  }, [tentarDeNovo])

  return (
    <section className={planejar.cartao} aria-labelledby="titulo-das-metas">
      <div className={planejar.topo}>
        <h2 id="titulo-das-metas" className={mesStyles.tituloDoResumo}>
          Metas
        </h2>
        {emUso.length > 0 && (
          <Link to="/planejar/metas/nova" className={planejar.novo}>
            <Plus size={18} aria-hidden="true" />
            Nova meta
          </Link>
        )}
      </div>

      {dados.situacao === 'carregando' && (
        <p className={mesStyles.mensagem} role="status">
          Carregando as metas…
        </p>
      )}

      {dados.situacao === 'erro' && (
        <div className={mesStyles.vazio} role="alert">
          <p className={mesStyles.mensagem}>{dados.mensagem}</p>
          <button
            type="button"
            className={mesStyles.botaoSecundario}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {dados.situacao === 'pronto' && emUso.length === 0 && (
        <TelaVazia
          icone={PiggyBank}
          titulo="Quer juntar para quê?"
          texto="Uma viagem, uma reserva, um celular novo. Anote quanto guardou e veja quanto falta."
          acao={
            <Link
              to="/planejar/metas/nova"
              className={planejar.definirPrimeiro}
            >
              Criar uma meta
            </Link>
          }
        />
      )}

      {emUso.length > 0 && <Lista metas={emUso} />}

      {arquivadas.length > 0 && (
        <details className={mesStyles.diaADia}>
          <summary>Arquivadas ({arquivadas.length})</summary>
          <Lista metas={arquivadas} />
        </details>
      )}
    </section>
  )
}

function Lista({ metas }: { metas: Meta[] }) {
  const { visiveis } = useValoresVisiveis()
  return (
    <ul className={planejar.lista}>
      {metas.map((meta) => (
        <li key={meta.id}>
          <Link
            to={`/planejar/metas/${meta.id}`}
            state={{ esconderValores: !visiveis }}
            className={styles.linha}
          >
            <AnelDaMeta
              icone={meta.icone}
              cor={meta.cor}
              percentual={meta.percentual}
            />
            <span className={styles.textos}>
              <span className={planejar.nome}>{meta.nome}</span>{' '}
              <span className={styles.valores}>
                <strong>
                  <Valor valor={meta.guardado} />
                </strong>{' '}
                de <Valor valor={meta.valor} />
              </span>{' '}
              <span className={styles.ritmo}>
                <RitmoDaMeta meta={meta} />
              </span>
            </span>{' '}
            <span className={styles.percentual}>
              {Math.floor(meta.percentual)}%
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
