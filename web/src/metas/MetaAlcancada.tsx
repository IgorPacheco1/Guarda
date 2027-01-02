import { PartyPopper } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Meta } from '../api/tipos.ts'
import { classeDaCor } from '../categorias/corDaCategoria.ts'
import formulario from '../componentes/Formulario.module.css'
import { Valor } from '../mes/Valor.tsx'
import planejar from '../planejar/Planejar.module.css'
import styles from './Metas.module.css'

/**
 * A confirmação de quando a meta chega no valor (#445), no lugar do aviso de sempre. O ícone salta uma vez,
 * e a animação some com "reduzir movimento" (index.css). O foco vai para o título, para o leitor de tela
 * anunciar.
 */
export function MetaAlcancada({
  meta,
  desfazendo,
  aoDesfazer,
}: {
  meta: Meta
  desfazendo: boolean
  aoDesfazer: () => void
}) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    titulo.current?.focus()
    titulo.current?.scrollIntoView?.({ block: 'center' })
  }, [])

  return (
    <section
      className={`${planejar.cartao} ${styles.alcancada} ${classeDaCor(meta.cor)}`}
      aria-labelledby="titulo-da-alcancada"
    >
      <PartyPopper className={styles.festa} size={56} aria-hidden="true" />
      <h2
        id="titulo-da-alcancada"
        ref={titulo}
        tabIndex={-1}
        className={styles.tituloDaAlcancada}
      >
        Meta alcançada!
      </h2>
      <p className={styles.textoDaAlcancada}>
        Você juntou <Valor valor={meta.guardado} /> para {meta.nome}.
      </p>
      <button
        type="button"
        className={formulario.botaoSecundario}
        onClick={aoDesfazer}
        disabled={desfazendo}
      >
        Desfazer
      </button>
    </section>
  )
}
