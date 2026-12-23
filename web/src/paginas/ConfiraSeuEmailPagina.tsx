import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { reenviarConfirmacao } from '../api/auth.ts'
import { ErroDaApi } from '../api/cliente.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { CampoDeTexto } from '../componentes/CampoDeTexto.tsx'
import formulario from '../componentes/Formulario.module.css'
import { Logo } from '../componentes/Logo.tsx'
import autenticacao from '../sessao/Autenticacao.module.css'
import { mensagemDeFalha } from '../sessao/mensagens.ts'
import { validarEmail } from '../sessao/validacao.ts'

/**
 * "Confira seu e-mail" (#364, ADR-0043): depois de criar a conta, ou de tentar entrar sem ter
 * confirmado. Quem manda a pessoa para cá passa o e-mail no estado da navegação, e não no endereço,
 * que fica no histórico. Aberta direto (vindo de um link vencido, por exemplo), a tela pede o e-mail.
 *
 * O servidor responde igual tenha o e-mail conta ou não; os textos daqui também não afirmam que tem.
 */
export function ConfiraSeuEmailPagina() {
  const { state } = useLocation() as { state: { email?: string } | null }
  const conhecido = state?.email
  const [email, setEmail] = useState(conhecido ?? '')
  const [erroDoEmail, setErroDoEmail] = useState<string>()
  const [falha, setFalha] = useState<string>()
  const [aviso, setAviso] = useState<string>()
  const [enviando, setEnviando] = useState(false)

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault()
    const erro = validarEmail(email)
    setErroDoEmail(erro)
    setFalha(undefined)
    setAviso(undefined)
    if (erro) return

    setEnviando(true)
    try {
      await reenviarConfirmacao(email.trim())
      setAviso(
        'Pronto. Se este e-mail ainda precisa ser confirmado, um link novo chega em alguns minutos. Use sempre o mais recente.',
      )
    } catch (falhaDaApi) {
      const doCampo =
        falhaDaApi instanceof ErroDaApi
          ? falhaDaApi.erroDoCampo('email')
          : undefined
      if (doCampo && !conhecido) setErroDoEmail(doCampo)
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
          titulo={conhecido ? 'Confira seu e-mail' : 'Receber outro link'}
          descricao={
            conhecido
              ? undefined
              : 'Digite o e-mail que você usou para criar a conta.'
          }
        />
      </div>
      <form
        className={`${formulario.formulario} ${autenticacao.cartao}`}
        onSubmit={aoEnviar}
        noValidate
      >
        {conhecido ? (
          <>
            <p className={autenticacao.texto}>
              Mandamos um link para{' '}
              <strong className={autenticacao.email}>{conhecido}</strong>. Abra
              o e-mail e toque em “Confirmar meu e-mail” para poder entrar.
            </p>
            <p className={autenticacao.texto}>
              O link vale por 24 horas. Se não achar, olhe também no spam.
            </p>
          </>
        ) : (
          <CampoDeTexto
            id="confirmar-email"
            rotulo="E-mail"
            tipo="email"
            valor={email}
            aoMudar={setEmail}
            erro={erroDoEmail}
            autoComplete="email"
            autoFocus
          />
        )}
        {falha && (
          <p className={formulario.erro} role="alert">
            {falha}
          </p>
        )}
        <div>
          {/* Sempre na página: o leitor de tela só anuncia o que muda numa região que já existia. */}
          <div role="status">
            {aviso && <p className={autenticacao.aviso}>{aviso}</p>}
          </div>
          <div className={formulario.botoes}>
            <button
              type="submit"
              className={`${conhecido ? formulario.botaoSecundario : formulario.botaoPrincipal} ${formulario.botaoLargo}`}
              disabled={enviando}
            >
              {enviando
                ? 'Enviando…'
                : conhecido
                  ? 'Enviar outro link'
                  : 'Enviar link'}
            </button>
          </div>
        </div>
      </form>
      <p className={autenticacao.rodape}>
        Já confirmou?{' '}
        <Link to="/entrar" className={autenticacao.link}>
          Entrar
        </Link>
      </p>
    </main>
  )
}
