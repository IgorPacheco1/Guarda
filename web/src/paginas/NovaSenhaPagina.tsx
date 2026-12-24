import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { criarNovaSenha } from '../api/auth.ts'
import { ErroDaApi } from '../api/cliente.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { CampoDeTexto } from '../componentes/CampoDeTexto.tsx'
import formulario from '../componentes/Formulario.module.css'
import { Logo } from '../componentes/Logo.tsx'
import autenticacao from '../sessao/Autenticacao.module.css'
import { mensagemDeFalha } from '../sessao/mensagens.ts'
import { validarSenhaNova } from '../sessao/validacao.ts'

type Situacao = 'formulario' | 'trocada' | 'usado' | 'vencido' | 'invalido'

const TEXTOS: Record<Situacao, { titulo: string; descricao: string }> = {
  formulario: {
    titulo: 'Criar senha nova',
    descricao: 'Ao trocar, todos os aparelhos saem da sua conta.',
  },
  trocada: {
    titulo: 'Senha trocada',
    descricao: 'Agora é só entrar com a senha nova.',
  },
  usado: {
    titulo: 'Link já usado',
    descricao:
      'Cada link troca a senha uma vez só. Se precisar trocar de novo, peça outro.',
  },
  vencido: {
    titulo: 'Link vencido',
    descricao: 'O link vale por 30 minutos. Peça outro para trocar a senha.',
  },
  invalido: {
    titulo: 'Link inválido',
    descricao:
      'Confira se o endereço veio inteiro. Se você pediu mais de um link, só o mais recente funciona.',
  },
}

const SITUACAO_DO_STATUS: Partial<Record<number, Situacao>> = {
  404: 'invalido',
  409: 'usado',
  410: 'vencido',
}

/**
 * Aonde leva o link do "esqueci a senha" (#365, ADR-0043). O token vem depois do "#", parte que o
 * navegador não manda ao servidor. Trocar não abre a sessão: a pessoa entra com a senha nova.
 */
export function NovaSenhaPagina() {
  const token = useLocation().hash.slice(1)
  const [situacao, setSituacao] = useState<Situacao>(
    token ? 'formulario' : 'invalido',
  )
  const [senha, setSenha] = useState('')
  const [repetida, setRepetida] = useState('')
  const [erroDaSenha, setErroDaSenha] = useState<string>()
  const [erroDaRepetida, setErroDaRepetida] = useState<string>()
  const [falha, setFalha] = useState<string>()
  const [enviando, setEnviando] = useState(false)

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault()
    const erroSenha = validarSenhaNova(senha)
    const erroRepetida =
      !erroSenha && repetida !== senha ? 'As senhas não são iguais.' : undefined
    setErroDaSenha(erroSenha)
    setErroDaRepetida(erroRepetida)
    setFalha(undefined)
    if (erroSenha || erroRepetida) return

    setEnviando(true)
    try {
      await criarNovaSenha({ token, novaSenha: senha })
      setSituacao('trocada')
    } catch (erro) {
      const doCampo =
        erro instanceof ErroDaApi ? erro.erroDoCampo('novaSenha') : undefined
      const nova =
        erro instanceof ErroDaApi ? SITUACAO_DO_STATUS[erro.status] : undefined
      if (doCampo) setErroDaSenha(doCampo)
      else if (nova) setSituacao(nova)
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
      {situacao === 'formulario' ? (
        <form
          className={`${formulario.formulario} ${autenticacao.cartao}`}
          onSubmit={aoEnviar}
          noValidate
        >
          <CampoDeTexto
            id="nova-senha"
            rotulo="Nova senha"
            tipo="password"
            valor={senha}
            aoMudar={setSenha}
            erro={erroDaSenha}
            dica="Ao menos 8 caracteres. Uma frase longa protege mais que uma senha curta e complicada."
            autoComplete="new-password"
            autoFocus
          />
          <CampoDeTexto
            id="nova-senha-repetida"
            rotulo="Repita a nova senha"
            tipo="password"
            valor={repetida}
            aoMudar={setRepetida}
            erro={erroDaRepetida}
            autoComplete="new-password"
          />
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
              {enviando ? 'Trocando…' : 'Trocar senha'}
            </button>
          </div>
        </form>
      ) : (
        <div className={formulario.botoes}>
          <Link
            to={situacao === 'trocada' ? '/entrar' : '/esqueci-a-senha'}
            className={`${formulario.botaoPrincipal} ${formulario.botaoLargo} ${autenticacao.linkComoBotao}`}
          >
            {situacao === 'trocada' ? 'Entrar' : 'Pedir outro link'}
          </Link>
        </div>
      )}
    </main>
  )
}
