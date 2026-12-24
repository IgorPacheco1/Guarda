import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { esqueciASenha } from '../api/auth.ts'
import { ErroDaApi } from '../api/cliente.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { CampoDeTexto } from '../componentes/CampoDeTexto.tsx'
import formulario from '../componentes/Formulario.module.css'
import { Logo } from '../componentes/Logo.tsx'
import { LugarDaVerificacao } from '../robos/LugarDaVerificacao.tsx'
import { useVerificacaoDeRobos } from '../robos/useVerificacaoDeRobos.ts'
import autenticacao from '../sessao/Autenticacao.module.css'
import { mensagemDeFalha } from '../sessao/mensagens.ts'
import { validarEmail } from '../sessao/validacao.ts'

/**
 * "Esqueci a senha" (#365, ADR-0043): pede o e-mail e manda o link. O que a pessoa já digitou na tela de
 * entrar vem no estado da navegação. O servidor responde igual tenha o e-mail conta ou não, e o texto
 * daqui também não afirma que tem.
 */
export function EsqueciASenhaPagina() {
  const { state } = useLocation() as { state: { email?: string } | null }
  const [email, setEmail] = useState(state?.email ?? '')
  const [erroDoEmail, setErroDoEmail] = useState<string>()
  const [falha, setFalha] = useState<string>()
  const [enviadoPara, setEnviadoPara] = useState<string>()
  const [enviando, setEnviando] = useState(false)
  const { lugar, pedindo, obterProva } =
    useVerificacaoDeRobos('esqueci-a-senha')

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault()
    const erro = validarEmail(email)
    setErroDoEmail(erro)
    setFalha(undefined)
    setEnviadoPara(undefined)
    if (erro) return

    setEnviando(true)
    try {
      await esqueciASenha(email.trim(), await obterProva())
      setEnviadoPara(email.trim())
    } catch (falhaDaApi) {
      const doCampo =
        falhaDaApi instanceof ErroDaApi
          ? falhaDaApi.erroDoCampo('email')
          : undefined
      if (doCampo) setErroDoEmail(doCampo)
      else setFalha(mensagemDeFalha(falhaDaApi))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className={autenticacao.pagina}>
      <div className={autenticacao.topo}>
        <Logo />
        <CabecalhoPagina
          titulo="Esqueci a senha"
          descricao="Mandamos um link para você criar uma senha nova."
        />
      </div>
      <form
        className={`${formulario.formulario} ${autenticacao.cartao}`}
        onSubmit={aoEnviar}
        noValidate
      >
        <CampoDeTexto
          id="esqueci-email"
          rotulo="E-mail"
          tipo="email"
          valor={email}
          aoMudar={setEmail}
          erro={erroDoEmail}
          autoComplete="email"
          autoFocus
        />
        <LugarDaVerificacao lugar={lugar} pedindo={pedindo} />
        {falha && (
          <p className={formulario.erro} role="alert">
            {falha}
          </p>
        )}
        <div>
          {/* Sempre na página: o leitor de tela só anuncia o que muda numa região que já existia. */}
          <div role="status">
            {enviadoPara && (
              <p className={autenticacao.aviso}>
                Se houver uma conta com{' '}
                <span className={autenticacao.email}>{enviadoPara}</span>, o
                link chega logo e vale por 30 minutos. Se não achar, olhe também
                no spam.
              </p>
            )}
          </div>
          <div className={formulario.botoes}>
            <button
              type="submit"
              className={`${enviadoPara ? formulario.botaoSecundario : formulario.botaoPrincipal} ${formulario.botaoLargo}`}
              disabled={enviando}
            >
              {enviando
                ? 'Enviando…'
                : enviadoPara
                  ? 'Enviar outro link'
                  : 'Enviar link'}
            </button>
          </div>
        </div>
      </form>
      <p className={autenticacao.rodape}>
        Lembrou da senha?{' '}
        <Link to="/entrar" className={autenticacao.link}>
          Entrar
        </Link>
      </p>
    </main>
  )
}
