import { ChevronLeft } from 'lucide-react'
import { useEffect, type MouseEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import styles from './Documento.module.css'
import conta from '../conta/Conta.module.css'
import { EMAIL_DE_CONTATO, VERSAO_DOS_DOCUMENTOS } from './contato.ts'

/** Moldura da política de privacidade e dos termos de uso (#367). Abre com ou sem login. */
export function Documento({
  titulo,
  children,
}: {
  titulo: string
  children: ReactNode
}) {
  const navegar = useNavigate()
  const local = useLocation()

  // Quem vem do fim de uma tela comprida (a Conta) começa a ler do começo.
  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [local.pathname])

  function voltar(evento: MouseEvent) {
    // Aberta direto (outra aba, um link): não há para onde voltar, e o link leva ao começo do app.
    if (local.key === 'default') return
    evento.preventDefault()
    void navegar(-1)
  }

  return (
    <main className={styles.pagina}>
      <Link to="/" className={conta.voltar} onClick={voltar}>
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar
      </Link>
      <CabecalhoPagina titulo={titulo} />
      <p className={styles.data}>Versão de {VERSAO_DOS_DOCUMENTOS}</p>
      <div className={styles.texto}>{children}</div>
    </main>
  )
}

/** O e-mail do projeto, como link. */
export function Contato() {
  return <a href={`mailto:${EMAIL_DE_CONTATO}`}>{EMAIL_DE_CONTATO}</a>
}
