import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { cadastrar } from '../api/auth.ts'
import { ErroDaApi } from '../api/cliente.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { CampoDeTexto } from '../componentes/CampoDeTexto.tsx'
import documentos from '../documentos/Documento.module.css'
import formulario from '../componentes/Formulario.module.css'
import { LugarDaVerificacao } from '../robos/LugarDaVerificacao.tsx'
import { useVerificacaoDeRobos } from '../robos/useVerificacaoDeRobos.ts'
import autenticacao from '../sessao/Autenticacao.module.css'
import { mensagemDeFalha } from '../sessao/mensagens.ts'
import { useSessao } from '../sessao/useSessao.ts'
import {
  validarEmail,
  validarNomeDaPessoa,
  validarSenhaNova,
} from '../sessao/validacao.ts'

/**
 * Tela de criar conta. Ao dar certo, leva para "Confira seu e-mail": a conta só entra depois de abrir
 * o link (#364, ADR-0043). A demonstração não manda e-mail, então lá a pessoa já entra (ADR-0030).
 */
export function CriarContaPagina() {
  const { estado, entrar } = useSessao()
  const navegar = useNavigate()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [repetida, setRepetida] = useState('')
  const [erroDoNome, setErroDoNome] = useState<string>()
  const [erroDoEmail, setErroDoEmail] = useState<string>()
  const [erroDaSenha, setErroDaSenha] = useState<string>()
  const [erroDaRepetida, setErroDaRepetida] = useState<string>()
  const [falha, setFalha] = useState<string>()
  const [enviando, setEnviando] = useState(false)
  const { lugar, pedindo, obterProva } = useVerificacaoDeRobos('cadastro')

  if (estado.situacao === 'logado') {
    return <Navigate to="/" replace />
  }

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault()
    const erroNome = validarNomeDaPessoa(nome)
    const erroEmail = validarEmail(email)
    const erroSenha = validarSenhaNova(senha)
    const erroRepetida =
      !erroSenha && repetida !== senha ? 'As senhas não são iguais.' : undefined
    setErroDoNome(erroNome)
    setErroDoEmail(erroEmail)
    setErroDaSenha(erroSenha)
    setErroDaRepetida(erroRepetida)
    setFalha(undefined)
    if (erroNome || erroEmail || erroSenha || erroRepetida) return

    setEnviando(true)
    try {
      const conta = { email: email.trim(), senha }
      await cadastrar({ nome: nome.trim(), ...conta }, await obterProva())
      if (import.meta.env.MODE === 'demonstracao') {
        await entrar(conta)
      } else {
        // `replace`: o "voltar" não reabre o formulário de uma conta que já foi criada.
        await navegar('/confira-seu-email', {
          replace: true,
          state: { email: conta.email },
        })
      }
    } catch (erro) {
      // 400 com erros por campo (o servidor recusou algo que o app deixou passar).
      if (erro instanceof ErroDaApi && erro.erros.length > 0) {
        setErroDoNome(erro.erroDoCampo('nome'))
        setErroDoEmail(erro.erroDoCampo('email'))
        setErroDaSenha(erro.erroDoCampo('senha'))
      } else {
        setFalha(mensagemDeFalha(erro))
      }
      setEnviando(false)
    }
  }

  return (
    // <main>: fora do Layout, a tela precisa da própria região principal (leitor de tela, #154).
    <main className={autenticacao.pagina}>
      <div className={autenticacao.topo}>
        <Logo />
        <CabecalhoPagina
          titulo="Criar conta"
          descricao="Cada conta vê só os próprios lançamentos."
        />
      </div>
      <form
        className={`${formulario.formulario} ${autenticacao.cartao}`}
        onSubmit={aoEnviar}
        noValidate
      >
        <CampoDeTexto
          id="conta-nome"
          rotulo="Seu nome"
          valor={nome}
          aoMudar={setNome}
          erro={erroDoNome}
          dica="Aparece no seu perfil. Dá para mudar depois."
          autoComplete="name"
          autoFocus
        />
        <CampoDeTexto
          id="conta-email"
          rotulo="E-mail"
          tipo="email"
          valor={email}
          aoMudar={setEmail}
          erro={erroDoEmail}
          autoComplete="email"
        />
        <CampoDeTexto
          id="conta-senha"
          rotulo="Senha"
          tipo="password"
          valor={senha}
          aoMudar={setSenha}
          erro={erroDaSenha}
          dica="Ao menos 8 caracteres. Uma frase longa protege mais que uma senha curta e complicada."
          autoComplete="new-password"
        />
        <CampoDeTexto
          id="conta-repetida"
          rotulo="Repita a senha"
          tipo="password"
          valor={repetida}
          aoMudar={setRepetida}
          erro={erroDaRepetida}
          autoComplete="new-password"
        />
        {/* Em outra aba, para não perder o que já foi digitado. */}
        <p className={documentos.concordancia}>
          Ao criar a conta, você concorda com os{' '}
          <Link to="/termos" target="_blank">
            Termos de uso
          </Link>{' '}
          e confirma que leu a{' '}
          <Link to="/privacidade" target="_blank">
            Política de privacidade
          </Link>{' '}
          (abrem em outra aba).
        </p>
        <LugarDaVerificacao lugar={lugar} pedindo={pedindo} />
        {falha && (
          <p className={formulario.erro} role="alert">
            {falha}
          </p>
        )}
        <div className={formulario.botoes}>
          <button
            type="submit"
            className={`${formulario.botaoPrincipal} ${formulario.botaoLargo}`}
            disabled={enviando}
          >
            {enviando ? 'Criando…' : 'Criar conta'}
          </button>
        </div>
      </form>
      <p className={autenticacao.rodape}>
        Já tem conta?{' '}
        <Link to="/entrar" className={autenticacao.link}>
          Entrar
        </Link>
      </p>
    </main>
  )
}
