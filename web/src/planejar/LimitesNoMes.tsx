import { Link } from 'react-router'
import type { CategoriaNoOrcamento } from '../api/tipos.ts'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import contas from '../contas/Contas.module.css'
import type { Mes } from '../formatacao/datas.ts'
import mesStyles from '../mes/Mes.module.css'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import { classeDaSituacao } from './classeDaSituacao.ts'
import styles from './Planejar.module.css'
import { SituacaoDoLimite } from './SituacaoDoLimite.tsx'

/** Quantas categorias o aviso mostra; o resto fica em Planejar. */
const NO_BLOCO = 3

/**
 * O aviso do Mês (#441, protótipo 2 do M13): só as categorias que chegaram a 80% do limite ou passaram, da
 * mais comprometida para a menos. Sem nenhuma assim, não aparece.
 */
export function LimitesNoMes({
  mes,
  limites,
}: {
  mes: Mes
  limites: CategoriaNoOrcamento[]
}) {
  const { visiveis } = useValoresVisiveis()
  const emAviso = limites.filter(({ situacao }) => situacao !== 'DENTRO')
  if (emAviso.length === 0) return null
  const restantes = emAviso.length - NO_BLOCO

  return (
    <section className={mesStyles.resumo} aria-labelledby="titulo-dos-limites">
      <div className={mesStyles.topoDoResumo}>
        <h2 id="titulo-dos-limites" className={mesStyles.tituloDoResumo}>
          Seus limites
        </h2>
        <Link
          to={`/planejar?m=${mes}`}
          state={{ esconderValores: !visiveis }}
          className={contas.verTodas}
          aria-label="Ver todos os limites"
        >
          Ver todos
        </Link>
      </div>
      <ul className={styles.avisos}>
        {emAviso.slice(0, NO_BLOCO).map((limite) => (
          <li
            key={limite.id}
            className={`${styles.aviso} ${classeDaSituacao(limite.situacao)}`}
          >
            <IconeDaCategoria
              icone={limite.icone}
              cor={limite.cor}
              tamanho="pequeno"
            />
            <span>
              <span className={styles.nome}>{limite.nome}</span>{' '}
              <SituacaoDoLimite limite={limite} />
            </span>
          </li>
        ))}
      </ul>
      {restantes > 0 && (
        <p className={mesStyles.mensagem}>
          Mais {restantes} {restantes === 1 ? 'categoria' : 'categorias'}
        </p>
      )}
    </section>
  )
}
