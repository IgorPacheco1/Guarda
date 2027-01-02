import {
  CORES_DE_CATEGORIA,
  ICONES_DE_CATEGORIA,
  nomeDaCor,
  NOMES_DOS_ICONES,
  NOMES_LEGIVEIS_DOS_ICONES,
  type CorDeCategoria,
  type IconeDeCategoria,
} from './aparencia.ts'
import styles from './Categorias.module.css'
import { classeDaCor } from './corDaCategoria.ts'

/** O ícone e a cor (ADR-0031), iguais na folha da categoria (#192) e na meta (#444). */
export function EscolhaDeAparencia({
  icone,
  cor,
  aoEscolherIcone,
  aoEscolherCor,
}: {
  icone: string
  cor: CorDeCategoria
  aoEscolherIcone: (icone: IconeDeCategoria) => void
  aoEscolherCor: (cor: CorDeCategoria) => void
}) {
  return (
    <>
      <fieldset className={styles.escolha}>
        <legend className={styles.rotulo}>Ícone</legend>
        <div className={styles.gradeDeIcones}>
          {NOMES_DOS_ICONES.map((nome) => {
            const Desenho = ICONES_DE_CATEGORIA[nome]
            return (
              <button
                key={nome}
                type="button"
                className={`${styles.opcaoDeIcone} ${classeDaCor(cor)}`}
                aria-label={NOMES_LEGIVEIS_DOS_ICONES[nome]}
                aria-pressed={icone === nome}
                onClick={() => aoEscolherIcone(nome)}
              >
                <Desenho size={22} aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset className={styles.escolha}>
        <legend className={styles.rotulo}>Cor</legend>
        <div className={styles.gradeDeCores}>
          {CORES_DE_CATEGORIA.map((opcao) => (
            <button
              key={opcao}
              type="button"
              className={`${styles.opcaoDeCor} ${classeDaCor(opcao)}`}
              aria-label={nomeDaCor(opcao)}
              aria-pressed={cor === opcao}
              onClick={() => aoEscolherCor(opcao)}
            >
              <span className={styles.amostraDaCor} />
            </button>
          ))}
        </div>
      </fieldset>
    </>
  )
}
