import { useState } from 'react'
import type { Meta, MovimentoDaMeta } from '../api/tipos.ts'
import formulario from '../componentes/Formulario.module.css'
import { Valor } from '../mes/Valor.tsx'
import { FolhaDoMovimento } from './FolhaDoMovimento.tsx'
import styles from './Metas.module.css'

/**
 * Os botões da meta (#445, protótipo 5 do M13). Com prazo, guardar o valor do mês é um toque só; qualquer
 * outro valor, ou outro dia, abre a folha.
 */
export function GuardarERetirar({
  meta,
  enviando,
  anotar,
  guardarNumToque,
}: {
  meta: Meta
  enviando: boolean
  anotar: (movimento: MovimentoDaMeta) => Promise<void>
  guardarNumToque: (valor: number) => Promise<void>
}) {
  const [folha, setFolha] = useState<MovimentoDaMeta['tipo'] | null>(null)
  const { porMes } = meta
  return (
    <div className={styles.botoes}>
      {porMes === null ? (
        <button
          type="button"
          className={formulario.botaoPrincipal}
          onClick={() => setFolha('GUARDAR')}
          disabled={enviando}
        >
          Guardar
        </button>
      ) : (
        <>
          <button
            type="button"
            className={formulario.botaoPrincipal}
            onClick={() => void guardarNumToque(porMes)}
            disabled={enviando}
          >
            Guardar <Valor valor={porMes} />
          </button>
          <button
            type="button"
            className={formulario.botaoSecundario}
            onClick={() => setFolha('GUARDAR')}
            disabled={enviando}
          >
            Outro valor
          </button>
        </>
      )}
      {meta.guardado > 0 && (
        <button
          type="button"
          className={formulario.botaoSecundario}
          onClick={() => setFolha('RETIRAR')}
          disabled={enviando}
        >
          Retirar
        </button>
      )}

      {folha && (
        <FolhaDoMovimento
          tipo={folha}
          meta={meta}
          aoEnviar={anotar}
          aoFechar={() => setFolha(null)}
        />
      )}
    </div>
  )
}
