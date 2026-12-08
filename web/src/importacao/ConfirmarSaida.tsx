import { useEffect, useRef } from 'react'
import categorias from '../categorias/Categorias.module.css'
import formulario from '../componentes/Formulario.module.css'

type Props = {
  aoSair: () => void
  aoFicar: () => void
}

/**
 * Pergunta antes de sair da revisão (#278): a prévia só existe nesta tela, então sair perde a
 * revisão e é preciso escolher o arquivo de novo. O foco começa em "Continuar revisando", o
 * caminho seguro; Esc também fica.
 */
export function ConfirmarSaida({ aoSair, aoFicar }: Props) {
  const janela = useRef<HTMLDialogElement>(null)
  const ficar = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const quemAbriu = document.activeElement
    janela.current?.showModal()
    ficar.current?.focus()
    return () => {
      if (quemAbriu instanceof HTMLElement) quemAbriu.focus()
    }
  }, [])

  return (
    <dialog
      ref={janela}
      role="alertdialog"
      className={categorias.folha}
      aria-labelledby="titulo-sair-da-revisao"
      aria-describedby="texto-sair-da-revisao"
      onClose={aoFicar}
    >
      <div className={categorias.formularioDaFolha}>
        <h2 id="titulo-sair-da-revisao" className={categorias.tituloDaFolha}>
          Sair sem salvar?
        </h2>
        <p id="texto-sair-da-revisao" className={categorias.dica}>
          Os lançamentos deste extrato ainda não foram salvos. Se sair, a
          revisão se perde e é preciso escolher o arquivo de novo.
        </p>
        <div className={categorias.botoesDaFolha}>
          <button
            ref={ficar}
            type="button"
            className={formulario.botaoPrincipal}
            onClick={() => janela.current?.close()}
          >
            Continuar revisando
          </button>
          <button
            type="button"
            className={formulario.botaoPerigo}
            onClick={aoSair}
          >
            Sair sem salvar
          </button>
        </div>
      </div>
    </dialog>
  )
}
