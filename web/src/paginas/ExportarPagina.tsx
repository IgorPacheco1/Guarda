import { ChevronLeft } from 'lucide-react'
import { Link } from 'react-router'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import styles from '../conta/Conta.module.css'
import { ExportarDados } from '../conta/ExportarDados.tsx'

/** "Exportar meus dados" numa tela própria (#269), aberta pelo grupo "Seus dados" da Conta. */
export function ExportarPagina() {
  return (
    <>
      <Link to="/conta" className={styles.voltar}>
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar para a Conta
      </Link>
      <CabecalhoPagina titulo="Exportar meus dados" />
      <ExportarDados />
    </>
  )
}
