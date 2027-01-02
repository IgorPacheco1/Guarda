import { listarMovimentos } from '../api/metas.ts'
import { useMemo } from 'react'
import { formatarDiaDaLista } from '../formatacao/datas.ts'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import planejar from '../planejar/Planejar.module.css'
import { useConsulta } from '../visaoGeral/useConsulta.ts'
import styles from './Metas.module.css'

/** Cada vez que a pessoa guardou ou retirou, do mais recente para o mais antigo (#444). */
export function MovimentosDaMeta({ metaId }: { metaId: string }) {
  const consulta = useMemo(() => () => listarMovimentos(metaId), [metaId])
  const { dados, tentarDeNovo } = useConsulta(
    consulta,
    'Não foi possível carregar os movimentos.',
  )
  return (
    <section
      className={planejar.cartao}
      aria-labelledby="titulo-dos-movimentos"
    >
      <h2 id="titulo-dos-movimentos" className={mesStyles.tituloDoResumo}>
        Movimentos
      </h2>

      {dados.situacao === 'carregando' && (
        <p className={mesStyles.mensagem} role="status">
          Carregando os movimentos…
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

      {dados.situacao === 'pronto' &&
        (dados.resposta.length === 0 ? (
          <p className={mesStyles.mensagem}>
            Você ainda não guardou nada nesta meta.
          </p>
        ) : (
          <ul className={planejar.lista}>
            {dados.resposta.map(({ id, tipo, valor, data }) => (
              <li key={id} className={styles.movimento}>
                <span className={styles.textos}>
                  <span className={planejar.nome}>
                    {tipo === 'GUARDAR' ? 'Guardou' : 'Retirou'}
                  </span>{' '}
                  <span className={styles.ritmo}>
                    {formatarDiaDaLista(data)}
                  </span>
                </span>{' '}
                <span
                  className={`${styles.valorDoMovimento} ${tipo === 'GUARDAR' ? styles.guardou : ''}`}
                >
                  {tipo === 'GUARDAR' ? '+ ' : '− '}
                  <Valor valor={valor} />
                </span>
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}
