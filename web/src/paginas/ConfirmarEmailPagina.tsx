import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { confirmarEmail } from '../api/auth.ts'
import { ErroDaApi } from '../api/cliente.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import formulario from '../componentes/Formulario.module.css'
import { Logo } from '../componentes/Logo.tsx'
import autenticacao from '../sessao/Autenticacao.module.css'
import { mensagemDeFalha } from '../sessao/mensagens.ts'

type Situacao = 'pronto' | 'confirmado' | 'usado' | 'vencido' | 'invalido'

const TEXTOS: Record<Situacao, { titulo: string; descricao: string }> = {
  pronto: {
    titulo: 'Confirmar e-mail',
    descricao: 'Toque no botão para confirmar que este e-mail é seu.',
  },
  confirmado: {
    titulo: 'E-mail confirmado',
    descricao: 'Sua conta está pronta. Agora é só entrar com a sua senha.',
  },
  usado: {
    titulo: 'E-mail já confirmado',
    descricao: 'Este link já foi usado. É só entrar com a sua senha.',
  },
  vencido: {
    titulo: 'Link vencido',
    descricao: 'O link vale por 24 horas. Peça outro para confirmar.',
  },
  invalido: {
    titulo: 'Link inválido',
    descricao:
      'Confira se o endereço veio inteiro. Se você pediu mais de um link, só o mais recente funciona.',
  },
}

const SITUACAO_DO_STATUS: Partial<Record<number, Situacao>> = {
  400: 'invalido',
  404: 'invalido',
  409: 'usado',
  410: 'vencido',
}

/**
 * Aonde leva o link do e-mail de confirmação (#364, ADR-0043). O token vem depois do "#", parte que o
 * navegador não manda ao servidor.
 *
 * Pede um toque em vez de confirmar sozinha: alguns programas de e-mail abrem os links para procurar
 * vírus, e isso confirmaria uma conta que a pessoa nem viu.
 */
export function ConfirmarEmailPagina() {
  const token = useLocation().hash.slice(1)
  const [situacao, setSituacao] = useState<Situacao>(
    token ? 'pronto' : 'invalido',
  )
  const [falha, setFalha] = useState<string>()
  const [enviando, setEnviando] = useState(false)

  async function confirmar() {
    setFalha(undefined)
    setEnviando(true)
    try {
      await confirmarEmail(token)
      setSituacao('confirmado')
    } catch (erro) {
      const nova =
        erro instanceof ErroDaApi ? SITUACAO_DO_STATUS[erro.status] : undefined
      if (nova) setSituacao(nova)
      else setFalha(mensagemDeFalha(erro))
    } finally {
      setEnviando(false)
    }
  }

  const { titulo, descricao } = TEXTOS[situacao]
  return (
    <main className={autenticacao.pagina}>
      {/* role="status": o leitor de tela anuncia o resultado, que troca o título da tela. */}
      <div className={autenticacao.topo} role="status">
        <Logo />
        <CabecalhoPagina titulo={titulo} descricao={descricao} />
      </div>
      {falha && (
        <p className={formulario.erro} role="alert">
          {falha}
        </p>
      )}
      <div className={formulario.botoes}>
        {situacao === 'pronto' && (
          <button
            type="button"
            className={`${formulario.botaoPrincipal} ${formulario.botaoLargo}`}
            onClick={confirmar}
            disabled={enviando}
          >
            {enviando ? 'Confirmando…' : 'Confirmar meu e-mail'}
          </button>
        )}
        {(situacao === 'confirmado' || situacao === 'usado') && (
          <Link
            to="/entrar"
            className={`${formulario.botaoPrincipal} ${formulario.botaoLargo} ${autenticacao.linkComoBotao}`}
          >
            Entrar
          </Link>
        )}
        {(situacao === 'vencido' || situacao === 'invalido') && (
          <Link
            to="/confira-seu-email"
            className={`${formulario.botaoPrincipal} ${formulario.botaoLargo} ${autenticacao.linkComoBotao}`}
          >
            Receber outro link
          </Link>
        )}
      </div>
    </main>
  )
}
