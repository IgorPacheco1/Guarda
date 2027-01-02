import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ErroDaApi } from '../api/cliente.ts'
import type { Meta, MovimentoDaMeta } from '../api/tipos.ts'
import folhas from '../categorias/Categorias.module.css'
import formulario from '../componentes/Formulario.module.css'
import { hoje as diaDeHoje, ontem as diaDeOntem } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import { CampoValor } from '../lancamento/CampoValor.tsx'
import { EscolhaDeData } from '../lancamento/EscolhaDeData.tsx'
import { gerarId } from '../lancamento/id.ts'
import { valorParaApi } from '../lancamento/valor.ts'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import { mensagemDoErro } from './mensagemDoErro.ts'

type Erros = { valor?: string; data?: string }

/**
 * Folha para guardar ou retirar qualquer valor (#445). Como as outras, é um `<dialog>` com `showModal()`
 * (#192) e não chama `close()` ao sair (#215).
 */
export function FolhaDoMovimento({
  tipo,
  meta,
  aoEnviar,
  aoFechar,
}: {
  tipo: MovimentoDaMeta['tipo']
  meta: Meta
  aoEnviar: (movimento: MovimentoDaMeta) => Promise<void>
  aoFechar: () => void
}) {
  const guardando = tipo === 'GUARDAR'
  const { visiveis } = useValoresVisiveis()
  const folha = useRef<HTMLDialogElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const hoje = diaDeHoje()
  const [digitos, setDigitos] = useState('')
  const [data, setData] = useState(hoje)
  const [erros, setErros] = useState<Erros>({})
  const [erroGeral, setErroGeral] = useState<string>()
  const [enviando, setEnviando] = useState(false)
  // Reenviar o mesmo movimento com o mesmo id não anota duas vezes; mudou alguma coisa, é outro.
  const tentado = useRef<MovimentoDaMeta | null>(null)

  useEffect(() => {
    const quemAbriu = document.activeElement
    folha.current?.showModal()
    campo.current?.focus()
    return () => {
      if (quemAbriu instanceof HTMLElement) quemAbriu.focus()
    }
  }, [])

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valor = valorParaApi(digitos)
    const errosLocais: Erros = {}
    if (valor === 0) {
      errosLocais.valor = 'Informe um valor maior que zero.'
    } else if (!guardando && valor > meta.guardado) {
      errosLocais.valor = 'Só dá para retirar o que está guardado nesta meta.'
    }
    if (!data) errosLocais.data = 'Escolha a data.'
    else if (data > hoje) errosLocais.data = 'A data não pode ser no futuro.'
    setErros(errosLocais)
    setErroGeral(undefined)
    if (errosLocais.valor) campo.current?.focus()
    if (errosLocais.valor || errosLocais.data) return

    const anterior = tentado.current
    const movimento =
      anterior?.valor === valor && anterior.data === data
        ? anterior
        : { id: gerarId(), tipo, valor, data }
    tentado.current = movimento
    setEnviando(true)
    try {
      await aoEnviar(movimento)
      aoFechar()
    } catch (erro) {
      if (erro instanceof ErroDaApi && erro.erros.length > 0) {
        setErros({
          valor: erro.erroDoCampo('valor'),
          data: erro.erroDoCampo('data'),
        })
      } else {
        setErroGeral(mensagemDoErro(erro))
      }
      setEnviando(false)
    }
  }

  return (
    <dialog
      ref={folha}
      className={folhas.folha}
      aria-labelledby="titulo-do-movimento"
      onClose={aoFechar}
    >
      <form
        className={folhas.formularioDaFolha}
        onSubmit={(evento) => void enviar(evento)}
        noValidate
        aria-labelledby="titulo-do-movimento"
      >
        <h2 id="titulo-do-movimento" className={folhas.tituloDaFolha}>
          {guardando ? 'Guardar em' : 'Retirar de'} {meta.nome}
        </h2>

        <CampoValor
          ref={campo}
          rotulo={guardando ? 'Quanto guardou' : 'Quanto retirou'}
          digitos={digitos}
          aoMudar={setDigitos}
          erro={erros.valor}
          dica={
            guardando || !visiveis
              ? undefined
              : `Guardado: ${formatarMoeda(meta.guardado)}`
          }
        />

        <EscolhaDeData
          data={data}
          hoje={hoje}
          ontem={diaDeOntem()}
          ate={hoje}
          aoMudar={setData}
          erro={erros.data}
        />

        <p className={folhas.dica}>
          O Guardá só anota: o dinheiro continua onde você deixou.
        </p>

        {erroGeral && (
          <p className={formulario.erro} role="alert">
            {erroGeral}
          </p>
        )}

        <div className={folhas.botoesDaFolha}>
          <button
            type="submit"
            className={formulario.botaoPrincipal}
            disabled={enviando}
          >
            {enviando ? 'Salvando…' : guardando ? 'Guardar' : 'Retirar'}
          </button>
          <button
            type="button"
            className={formulario.botaoSecundario}
            onClick={() => folha.current?.close()}
            disabled={enviando}
          >
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  )
}
