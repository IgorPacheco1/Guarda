import { classeDaCor } from '../categorias/corDaCategoria.ts'
import {
  ICONES_DE_CATEGORIA,
  ehIconeDeCategoria,
} from '../categorias/aparencia.ts'
import styles from './Metas.module.css'

/**
 * O progresso em volta do ícone da meta, na cor dela (#444). Só um desenho: a porcentagem aparece em texto
 * ao lado. `pathLength` faz a volta inteira valer 100, então o traço é a própria porcentagem.
 */
export function AnelDaMeta({
  icone,
  cor,
  percentual,
}: {
  icone: string
  cor: string
  percentual: number
}) {
  const Desenho =
    ICONES_DE_CATEGORIA[ehIconeDeCategoria(icone) ? icone : 'piggy-bank']
  const parte = Math.min(Math.max(percentual, 0), 100)
  return (
    <span className={`${styles.anel} ${classeDaCor(cor)}`} aria-hidden="true">
      <svg viewBox="0 0 56 56">
        <circle className={styles.fundoDoAnel} cx="28" cy="28" r="24" />
        {parte > 0 && (
          <circle
            className={styles.parteDoAnel}
            cx="28"
            cy="28"
            r="24"
            pathLength="100"
            strokeDasharray={`${parte} 100`}
            transform="rotate(-90 28 28)"
          />
        )}
      </svg>
      <Desenho className={styles.iconeDoAnel} focusable="false" />
    </span>
  )
}
