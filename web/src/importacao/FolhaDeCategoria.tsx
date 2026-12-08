import { useEffect, useRef, useState } from 'react'
import type { Categoria } from '../api/tipos.ts'
import categorias from '../categorias/Categorias.module.css'
import type { EstadoDasCategorias } from '../categorias/useCategorias.ts'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import formulario from '../componentes/Formulario.module.css'
import styles from './Importacao.module.css'
import type { ItemDaRevisao } from './revisao.ts'

type Props = {
  item: ItemDaRevisao
  /** Quantos outros lançamentos do extrato têm a mesma descrição (e o mesmo tipo). */
  iguais: number
  estado: EstadoDasCategorias
  aoTentarDeNovo: () => void
  aoEscolher: (categoria: Categoria, nosIguais: boolean) => void
  aoFechar: () => void
}

/**
 * Folha para trocar a categoria de um lançamento importado (#278). Mostra só as categorias do
 * tipo do lançamento e, quando há outros com a mesma descrição, oferece usar a escolha neles
 * também (já marcado: costuma ser o que a pessoa quer). Como a folha de categoria (#192), é um
 * `<dialog>` com `showModal()`: Esc fecha e o foco volta para quem abriu.
 */
export function FolhaDeCategoria({
  item,
  iguais,
  estado,
  aoTentarDeNovo,
  aoEscolher,
  aoFechar,
}: Props) {
  const folha = useRef<HTMLDialogElement>(null)
  const [nosIguais, setNosIguais] = useState(true)
  const tipo = item.linha.tipo
  const descricao = item.linha.descricao?.trim() || 'Sem descrição'

  useEffect(() => {
    const quemAbriu = document.activeElement
    folha.current?.showModal()
    // Ver a FolhaDaCategoria (#215): sem close() ao sair, só devolve o foco.
    return () => {
      if (quemAbriu instanceof HTMLElement) quemAbriu.focus()
    }
  }, [])

  const doTipo =
    estado.situacao === 'pronto'
      ? estado.categorias.filter((c) => c.tipo === tipo)
      : []

  return (
    <dialog
      ref={folha}
      className={categorias.folha}
      aria-labelledby="titulo-da-folha-da-importacao"
      onClose={aoFechar}
    >
      <div className={categorias.formularioDaFolha}>
        <div>
          <h2
            id="titulo-da-folha-da-importacao"
            className={categorias.tituloDaFolha}
          >
            Categoria
          </h2>
          <p className={categorias.dica}>{descricao}</p>
        </div>

        {estado.situacao === 'carregando' && (
          <p className={categorias.dica}>Carregando categorias…</p>
        )}
        {estado.situacao === 'erro' && (
          <>
            <p className={formulario.erro} role="alert">
              {estado.mensagem}
            </p>
            <button
              type="button"
              className={formulario.botaoSecundario}
              onClick={aoTentarDeNovo}
            >
              Tentar de novo
            </button>
          </>
        )}

        {iguais > 0 && (
          <label className={styles.usarNosIguais}>
            <input
              type="checkbox"
              checked={nosIguais}
              onChange={(evento) => setNosIguais(evento.target.checked)}
            />
            {iguais === 1
              ? 'Usar também no outro lançamento com esta descrição'
              : `Usar também nos outros ${iguais} lançamentos com esta descrição`}
          </label>
        )}

        {doTipo.length > 0 && (
          <ul
            className={styles.listaDeCategorias}
            aria-label={
              tipo === 'DESPESA'
                ? 'Categorias de despesa'
                : 'Categorias de receita'
            }
          >
            {doTipo.map((categoria) => (
              <li key={categoria.id}>
                <button
                  type="button"
                  className={styles.opcaoDeCategoria}
                  aria-pressed={categoria.id === item.categoria.id}
                  onClick={() => aoEscolher(categoria, iguais > 0 && nosIguais)}
                >
                  <IconeDaCategoria
                    icone={categoria.icone}
                    cor={categoria.cor}
                    tamanho="pequeno"
                  />
                  <span>{categoria.nome}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          className={formulario.botaoSecundario}
          onClick={() => folha.current?.close()}
        >
          Cancelar
        </button>
      </div>
    </dialog>
  )
}
