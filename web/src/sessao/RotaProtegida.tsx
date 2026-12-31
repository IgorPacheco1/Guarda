import { useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { Apresentacao } from '../apresentacao/Apresentacao.tsx'
import {
  lerEdicaoVista,
  passosNovos,
  salvarEdicaoVista,
} from '../apresentacao/edicoes.ts'
import { PASSOS } from '../apresentacao/passos.tsx'
import { PedirNomePagina } from '../paginas/PedirNomePagina.tsx'
import styles from './Autenticacao.module.css'
import { useSessao } from './useSessao.ts'

/**
 * Deixa passar só quem está logado (ADR-0027). Sem ninguém no aparelho, mostra "Carregando…"
 * enquanto o app pergunta ao servidor (quem já entrou aqui abre na hora, #326); sem sessão, leva
 * para a tela de entrar; sem nome (#194), pede o nome antes; com passos da apresentação que este
 * aparelho ainda não mostrou (#433), mostra eles e depois abre o endereço pedido.
 */
export function RotaProtegida({
  children,
  semApresentacao = false,
}: {
  children: ReactNode
  /** Para a rota que já é a própria apresentação. */
  semApresentacao?: boolean
}) {
  const { estado } = useSessao()
  // Sair desmonta esta rota: quem entrar depois começa com o que o aparelho guardar dele.
  const [passos, setPassos] = useState(() =>
    passosNovos(PASSOS, lerEdicaoVista()),
  )

  if (estado.situacao === 'carregando') {
    return (
      <p className={styles.carregando} role="status">
        Carregando…
      </p>
    )
  }
  if (estado.situacao === 'anonimo') {
    return <Navigate to="/entrar" replace />
  }
  // Conta de antes do nome existir (#193): pede o nome uma vez. Só com a sessão confirmada,
  // porque salvar o nome fala com o servidor; sem conexão, o app abre normalmente.
  if (estado.confirmada && estado.usuario.nome === null) {
    return <PedirNomePagina />
  }
  if (!semApresentacao && passos.length > 0) {
    return (
      <Apresentacao
        passos={passos}
        textoDoFim="Começar a usar"
        aoTerminar={() => {
          salvarEdicaoVista()
          setPassos([])
        }}
      />
    )
  }
  return children
}
