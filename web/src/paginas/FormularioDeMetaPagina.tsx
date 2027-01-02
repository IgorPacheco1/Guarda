import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ErroDaApi } from '../api/cliente.ts'
import {
  arquivarMeta,
  atualizarMeta,
  buscarMeta,
  criarMeta,
  excluirMeta,
} from '../api/metas.ts'
import type { Meta } from '../api/tipos.ts'
import {
  ehCorDeCategoria,
  type CorDeCategoria,
} from '../categorias/aparencia.ts'
import { EscolhaDeAparencia } from '../categorias/EscolhaDeAparencia.tsx'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import formulario from '../componentes/Formulario.module.css'
import { mesAtual, type Mes } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import { cursorNoFim } from '../lancamento/cursorNoFim.ts'
import editar from '../lancamento/Editar.module.css'
import lancamento from '../lancamento/Lancamento.module.css'
import {
  digitosDoCampo,
  formatarDigitos,
  valorParaApi,
} from '../lancamento/valor.ts'
import { EscolhaDoPrazo } from '../metas/EscolhaDoPrazo.tsx'
import { mensagemDoErro } from '../metas/mensagemDoErro.ts'
import {
  opcaoDoPrazo,
  prazoEscolhido,
  type OpcaoDePrazo,
} from '../metas/prazo.ts'
import { guardarPorMes, nomeDoPrazo } from '../metas/situacao.ts'

const TAMANHO_MAXIMO_DO_NOME = 50

type Erros = { nome?: string; valor?: string; prazo?: string }

type Carga =
  | { situacao: 'carregando' }
  | { situacao: 'pronto'; meta: Meta | null }
  | { situacao: 'naoEncontrada' }
  | { situacao: 'erro'; mensagem: string }

/**
 * Nova meta (`/planejar/metas/nova`) e editar uma meta (`/planejar/metas/:id/editar`) (#444, protótipo 6 do
 * M13). Só o nome e o valor são pedidos; o resto já vem com uma escolha.
 */
export function FormularioDeMetaPagina() {
  const { id } = useParams()
  const [carga, setCarga] = useState<Carga>(
    id === undefined
      ? { situacao: 'pronto', meta: null }
      : { situacao: 'carregando' },
  )
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    if (id === undefined) return
    let ativo = true
    buscarMeta(id)
      .then((meta) => {
        if (ativo) setCarga({ situacao: 'pronto', meta })
      })
      .catch((erro: unknown) => {
        if (!ativo) return
        setCarga(
          erro instanceof ErroDaApi && erro.status === 404
            ? { situacao: 'naoEncontrada' }
            : { situacao: 'erro', mensagem: mensagemDoErro(erro) },
        )
      })
    return () => {
      ativo = false
    }
  }, [id, tentativa])

  return (
    <>
      <Link
        to={id === undefined ? '/planejar' : `/planejar/metas/${id}`}
        className={editar.voltar}
      >
        <ChevronLeft aria-hidden="true" size={20} />
        {id === undefined ? 'Voltar para Planejar' : 'Voltar para a meta'}
      </Link>
      <CabecalhoPagina
        titulo={id === undefined ? 'Nova meta' : 'Editar meta'}
      />

      {carga.situacao === 'carregando' && (
        <p className={lancamento.mensagem} role="status">
          Carregando a meta…
        </p>
      )}

      {carga.situacao === 'naoEncontrada' && (
        <div className={editar.estado}>
          <p>Meta não encontrada. Ela pode ter sido excluída.</p>
          <Link to="/planejar">Ir para Planejar</Link>
        </div>
      )}

      {carga.situacao === 'erro' && (
        <div className={editar.estado}>
          <p role="alert">{carga.mensagem}</p>
          <button
            type="button"
            className={lancamento.botaoSecundario}
            onClick={() => {
              setCarga({ situacao: 'carregando' })
              setTentativa((n) => n + 1)
            }}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {carga.situacao === 'pronto' && <Formulario meta={carga.meta} />}
    </>
  )
}

function Formulario({ meta }: { meta: Meta | null }) {
  const navegar = useNavigate()
  const mesDeHoje = mesAtual()

  const [nome, setNome] = useState(meta?.nome ?? '')
  const [valor, setValor] = useState(
    meta ? String(Math.round(meta.valor * 100)) : '',
  )
  const [opcao, setOpcao] = useState<OpcaoDePrazo>(
    opcaoDoPrazo(meta?.prazo ?? null, mesDeHoje),
  )
  const [outro, setOutro] = useState({
    mes: meta?.prazo?.slice(5) ?? '',
    ano: meta?.prazo?.slice(0, 4) ?? '',
  })
  const [icone, setIcone] = useState<string>(meta?.icone ?? 'piggy-bank')
  const [cor, setCor] = useState<CorDeCategoria>(
    ehCorDeCategoria(meta?.cor) ? meta.cor : 'azul',
  )

  const [erros, setErros] = useState<Erros>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const campoNome = useRef<HTMLInputElement>(null)
  const campoValor = useRef<HTMLInputElement>(null)

  const prazo = prazoEscolhido(opcao, outro, mesDeHoje)

  /** Envia, mostrando o erro no lugar certo; se der certo, vai para `destino` com o aviso. */
  async function enviar(
    pedido: () => Promise<Meta | void>,
    aviso: string,
    destino: (salva: Meta | void) => string,
  ) {
    setErroGeral(null)
    setEnviando(true)
    try {
      const salva = await pedido()
      // replace: o "voltar" do celular não volta para o formulário já enviado.
      void navegar(destino(salva), { replace: true, state: { aviso } })
    } catch (erro) {
      if (erro instanceof ErroDaApi && erro.erros.length > 0) {
        setErros({
          nome: erro.erroDoCampo('nome'),
          valor: erro.erroDoCampo('valor'),
          prazo: erro.erroDoCampo('prazo'),
        })
      } else {
        setErroGeral(mensagemDoErro(erro))
      }
      setEnviando(false)
    }
  }

  function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setErroGeral(null)
    const errosLocais = validar(nome, valor, prazo, meta?.prazo, mesDeHoje)
    setErros(errosLocais)
    if (errosLocais.nome) campoNome.current?.focus()
    else if (errosLocais.valor) campoValor.current?.focus()
    if (Object.keys(errosLocais).length > 0) return

    const dados = {
      nome: nome.trim(),
      valor: valorParaApi(valor),
      icone,
      cor,
      prazo: prazo ?? undefined,
    }
    void enviar(
      () => (meta ? atualizarMeta(meta.id, dados) : criarMeta(dados)),
      meta ? 'Meta salva.' : 'Meta criada.',
      (salva) => `/planejar/metas/${(salva as Meta).id}`,
    )
  }

  return (
    <>
      <form className={lancamento.formulario} onSubmit={salvar} noValidate>
        <div className={lancamento.grupo}>
          <label htmlFor="nome-da-meta" className={lancamento.rotulo}>
            Nome
          </label>
          <input
            ref={campoNome}
            id="nome-da-meta"
            className={lancamento.campo}
            placeholder="Ex.: Viagem para a praia"
            autoComplete="off"
            maxLength={TAMANHO_MAXIMO_DO_NOME}
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
            aria-invalid={erros.nome ? true : undefined}
            aria-describedby={erros.nome ? 'erro-nome' : undefined}
          />
          {erros.nome && (
            <p id="erro-nome" className={lancamento.erroDoCampo}>
              {erros.nome}
            </p>
          )}
        </div>

        <div className={lancamento.grupo}>
          <label htmlFor="valor-da-meta" className={lancamento.rotulo}>
            Quanto quer juntar
          </label>
          <input
            ref={campoValor}
            id="valor-da-meta"
            className={lancamento.campo}
            inputMode="numeric"
            autoComplete="off"
            placeholder="R$ 0,00"
            value={valor ? `R$ ${formatarDigitos(valor)}` : ''}
            onChange={(evento) =>
              setValor(digitosDoCampo(evento.target.value, valor))
            }
            onSelect={cursorNoFim}
            aria-invalid={erros.valor ? true : undefined}
            aria-describedby={erros.valor ? 'erro-valor' : undefined}
          />
          {erros.valor && (
            <p id="erro-valor" className={lancamento.erroDoCampo}>
              {erros.valor}
            </p>
          )}
        </div>

        <EscolhaDoPrazo
          opcao={opcao}
          aoEscolher={setOpcao}
          outro={outro}
          aoMudarOutro={setOutro}
          mesDeHoje={mesDeHoje}
          erro={erros.prazo}
          conta={textoDaConta(
            valorParaApi(valor) - (meta?.guardado ?? 0),
            prazo,
            mesDeHoje,
          )}
        />

        <EscolhaDeAparencia
          icone={icone}
          cor={cor}
          aoEscolherIcone={setIcone}
          aoEscolherCor={setCor}
        />

        {erroGeral && (
          <p className={lancamento.erroGeral} role="alert">
            {erroGeral}
          </p>
        )}

        <button
          type="submit"
          className={lancamento.botaoPrincipal}
          disabled={enviando}
        >
          {enviando ? 'Salvando…' : meta ? 'Salvar alterações' : 'Criar meta'}
        </button>
      </form>

      {meta && (
        <ArquivarOuExcluir
          meta={meta}
          enviando={enviando}
          aoArquivar={(arquivada) =>
            void enviar(
              () => arquivarMeta(meta.id, arquivada),
              arquivada ? 'Meta arquivada.' : 'Meta de volta.',
              () => (arquivada ? '/planejar' : `/planejar/metas/${meta.id}`),
            )
          }
          aoExcluir={() =>
            void enviar(
              () => excluirMeta(meta.id),
              'Meta excluída.',
              () => '/planejar',
            )
          }
        />
      )}
    </>
  )
}

function validar(
  nome: string,
  valor: string,
  prazo: Mes | null | undefined,
  prazoSalvo: Mes | null | undefined,
  mesDeHoje: Mes,
): Erros {
  const erros: Erros = {}
  if (!nome.trim()) erros.nome = 'O nome é obrigatório.'
  if (!valor) erros.valor = 'Informe quanto quer juntar.'
  if (prazo === undefined) {
    erros.prazo = 'Escolha o mês e o ano.'
  } else if (prazo !== null && prazo < mesDeHoje && prazo !== prazoSalvo) {
    // O prazo que já venceu pode continuar: quem só quer trocar o nome não precisa mexer nele.
    erros.prazo = 'O prazo deve ser este mês ou um depois dele.'
  }
  return erros
}

/** "Guarde R$ 500,00 por mês até junho", enquanto a pessoa preenche. Vazio se ainda não dá para dizer. */
function textoDaConta(
  falta: number,
  prazo: Mes | null | undefined,
  mesDeHoje: Mes,
): string {
  const porMes = prazo ? guardarPorMes(falta, prazo, mesDeHoje) : null
  return prazo && porMes !== null
    ? `Guarde ${formatarMoeda(porMes)} por mês até ${nomeDoPrazo(prazo, mesDeHoje)}`
    : ''
}

function ArquivarOuExcluir({
  meta,
  enviando,
  aoArquivar,
  aoExcluir,
}: {
  meta: Meta
  enviando: boolean
  aoArquivar: (arquivada: boolean) => void
  aoExcluir: () => void
}) {
  const [confirmando, setConfirmando] = useState(false)
  const botaoCancelar = useRef<HTMLButtonElement>(null)

  // Ao abrir a confirmação, o foco vai para "Cancelar": um Enter sem querer não apaga nada.
  useEffect(() => {
    if (confirmando) botaoCancelar.current?.focus()
  }, [confirmando])

  return (
    <section className={editar.exclusao} aria-label="Arquivar ou excluir">
      {confirmando ? (
        <>
          <p className={editar.pergunta}>
            Excluir esta meta? Os movimentos dela também são apagados, e não dá
            para desfazer. O saldo dos meses não muda.
          </p>
          <div className={formulario.botoes}>
            <button
              ref={botaoCancelar}
              type="button"
              className={formulario.botaoSecundario}
              onClick={() => setConfirmando(false)}
              disabled={enviando}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={formulario.botaoPerigo}
              onClick={aoExcluir}
              disabled={enviando}
            >
              {enviando ? 'Excluindo…' : 'Excluir'}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={formulario.botoes}>
            {/* Sem perguntar: dá para trazer de volta. */}
            <button
              type="button"
              className={formulario.botaoSecundario}
              onClick={() => aoArquivar(!meta.arquivada)}
              disabled={enviando}
            >
              {meta.arquivada ? 'Trazer de volta' : 'Arquivar meta'}
            </button>
            <button
              type="button"
              className={formulario.botaoPerigo}
              onClick={() => setConfirmando(true)}
              disabled={enviando}
            >
              Excluir meta
            </button>
          </div>
          {!meta.arquivada && (
            <p className={lancamento.mensagem}>
              Arquivar tira a meta da lista e guarda os movimentos.
            </p>
          )}
        </>
      )}
    </section>
  )
}
