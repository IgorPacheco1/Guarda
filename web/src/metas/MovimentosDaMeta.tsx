import { listarMovimentos } from '../api/metas.ts'
import { useEffect, useState } from 'react'
import type { MovimentoDaMeta } from '../api/tipos.ts'
import { formatarDiaDaLista } from '../formatacao/datas.ts'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import planejar from '../planejar/Planejar.module.css'
import type { Consulta } from '../visaoGeral/useConsulta.ts'
import { mensagemDoErro } from './mensagemDoErro.ts'
import styles from './Metas.module.css'

/** Cada vez que a pessoa guardou ou retirou, do mais recente para o mais antigo (#444). */
export function MovimentosDaMeta({
  metaId,
  versao,
  desfaziveis,
  enviando,
  aoDesfazer,
}: {
  metaId: string
  /** Muda depois de guardar, retirar ou desfazer: a lista é buscada de novo, sem sumir enquanto isso. */
  versao: number
  /** Os anotados nesta visita à tela, que ainda dá para desfazer num toque. */
  desfaziveis: string[]
  enviando: boolean
  aoDesfazer: (id: string) => void
}) {
  const [dados, setDados] = useState<Consulta<MovimentoDaMeta[]>>({
    situacao: 'carregando',
  })
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let ativo = true
    listarMovimentos(metaId)
      .then((resposta) => {
        if (ativo) setDados({ situacao: 'pronto', resposta })
      })
      .catch((erro: unknown) => {
        if (ativo) {
          setDados({ situacao: 'erro', mensagem: mensagemDoErro(erro) })
        }
      })
    return () => {
      ativo = false
    }
  }, [metaId, versao, tentativa])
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
            onClick={() => {
              setDados({ situacao: 'carregando' })
              setTentativa((n) => n + 1)
            }}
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
                <span className={styles.valorComDesfazer}>
                  <span
                    className={`${styles.valorDoMovimento} ${tipo === 'GUARDAR' ? styles.guardou : ''}`}
                  >
                    {tipo === 'GUARDAR' ? '+ ' : '− '}
                    <Valor valor={valor} />
                  </span>
                  {desfaziveis.includes(id) && (
                    <button
                      type="button"
                      className={planejar.novo}
                      onClick={() => aoDesfazer(id)}
                      disabled={enviando}
                    >
                      Desfazer
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}
