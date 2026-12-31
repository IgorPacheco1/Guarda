import { useEffect, useRef, useState } from 'react'
import formulario from '../componentes/Formulario.module.css'
import styles from './Apresentacao.module.css'
import type { Passo } from './passos.tsx'

/**
 * A apresentação das funções do Guardá (#433): um passo por tela, com um exemplo do app, um título e
 * uma frase. "Pular" e o último botão fazem a mesma coisa: `aoTerminar`.
 */
export function Apresentacao({
  passos,
  textoDoFim,
  aoTerminar,
}: {
  passos: readonly Passo[]
  textoDoFim: string
  aoTerminar: () => void
}) {
  const [atual, setAtual] = useState(0)
  const titulo = useRef<HTMLHeadingElement>(null)
  const jaTrocou = useRef(false)

  // Ao trocar de passo, o foco vai para o título: o leitor de tela lê o passo novo, e o Tab segue
  // dali. Ao abrir, o foco fica onde está.
  useEffect(() => {
    if (!jaTrocou.current) return
    titulo.current?.focus({ preventScroll: true })
    // Em tela baixa a página rola: o passo novo começa do alto, com o exemplo à vista.
    document.documentElement.scrollTop = 0
  }, [atual])

  function irPara(passo: number) {
    jaTrocou.current = true
    setAtual(passo)
  }

  const passo = passos[atual]
  const ultimo = atual === passos.length - 1
  if (!passo) return null

  return (
    <main className={styles.pagina}>
      <div className={styles.topo}>
        <div
          className={styles.progresso}
          role="img"
          aria-label={`Passo ${atual + 1} de ${passos.length}`}
        >
          {passos.map(({ titulo: nome }, i) => (
            <span
              key={nome}
              className={i <= atual ? styles.tracoFeito : styles.traco}
            />
          ))}
        </div>
        {!ultimo && (
          <button type="button" className={styles.pular} onClick={aoTerminar}>
            Pular
          </button>
        )}
      </div>

      <div key={atual} className={styles.passo}>
        <div
          className={styles.quadro}
          role="img"
          aria-label={passo.descricaoDoExemplo}
        >
          <div className={styles.exemplo}>{passo.exemplo}</div>
        </div>
        <div className={styles.explicacao}>
          <h1 ref={titulo} tabIndex={-1} className={styles.titulo}>
            {passo.titulo}
          </h1>
          <p className={styles.texto}>{passo.texto}</p>
        </div>
      </div>

      <div className={styles.botoes}>
        {atual > 0 && (
          <button
            type="button"
            className={formulario.botaoSecundario}
            onClick={() => irPara(atual - 1)}
          >
            Voltar
          </button>
        )}
        <button
          type="button"
          className={`${formulario.botaoPrincipal} ${formulario.botaoLargo}`}
          onClick={() => (ultimo ? aoTerminar() : irPara(atual + 1))}
        >
          {ultimo ? textoDoFim : 'Continuar'}
        </button>
      </div>
    </main>
  )
}
