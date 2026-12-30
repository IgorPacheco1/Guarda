import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ErroDaApi } from '../api/cliente.ts'
import {
  atualizarConta,
  buscarConta,
  criarConta,
  excluirConta,
} from '../api/contas.ts'
import type { ContaEnviada, Repeticao, TipoCategoria } from '../api/tipos.ts'
import { useCategorias } from '../categorias/useCategorias.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import formulario from '../componentes/Formulario.module.css'
import type { BoletoLido } from '../contas/boleto.ts'
import { CampoDoBoleto } from '../contas/CampoDoBoleto.tsx'
import { mensagemDoErro } from '../contas/conexao.ts'
import styles from '../contas/Contas.module.css'
import { PorQuantoTempo } from '../contas/PorQuantoTempo.tsx'
import {
  limitesDoVencimento,
  mesesValidos,
  numeroDeParcelas,
  PARCELAS_MAXIMAS,
  PARCELAS_MINIMAS,
  TAMANHO_MAXIMO_DA_DESCRICAO,
  validarConta,
  type ErrosDaConta,
} from '../contas/validacao.ts'
import { ultimoVencimento } from '../contas/vencimentos.ts'
import { hoje as calcularHoje, formatarData } from '../formatacao/datas.ts'
import { CampoValor } from '../lancamento/CampoValor.tsx'
import editar from '../lancamento/Editar.module.css'
import { EscolhaDeCategoria } from '../lancamento/EscolhaDeCategoria.tsx'
import lancamento from '../lancamento/Lancamento.module.css'
import { valorParaApi } from '../lancamento/valor.ts'

type Carga =
  | { situacao: 'carregando' }
  | { situacao: 'pronto' }
  | { situacao: 'naoEncontrada' }
  | { situacao: 'erro'; mensagem: string }

const REPETICOES: { valor: Repeticao; rotulo: string }[] = [
  { valor: 'NAO_REPETE', rotulo: 'Não repete' },
  { valor: 'MENSAL', rotulo: 'Todo mês' },
  { valor: 'ANUAL', rotulo: 'Todo ano' },
  { valor: 'PARCELADA', rotulo: 'Parcelada' },
]

/** Valor da API (99.9) para os dígitos do campo de valor ("9990"). */
function digitosDoValor(valor: number): string {
  return Math.round(valor * 100).toString()
}

/**
 * Nova conta (`/contas/nova`) e editar uma conta (`/contas/:id`) (#305). Na nova, o código do
 * boleto pode preencher o valor e o vencimento (#306). Os campos: a pagar ou a receber,
 * descrição, valor, vencimento, categoria (só as do tipo) e repetição. Na parcelada, "em quantas
 * vezes" e a data da última parcela; na de todo mês, "por quanto tempo" (#400). Na edição, excluir com confirmação: os lançamentos que a
 * conta já gerou ficam. Depois de salvar ou excluir, volta para as Contas com um aviso.
 */
export function FormularioDeContaPagina() {
  const { id } = useParams()
  const editando = id !== undefined
  const navegar = useNavigate()
  const { estado: categorias, tentarDeNovo: recarregarCategorias } =
    useCategorias()
  const hoje = calcularHoje()
  const { minimo, maximo } = limitesDoVencimento(hoje)

  const [carga, setCarga] = useState<Carga>(
    editando ? { situacao: 'carregando' } : { situacao: 'pronto' },
  )
  const [tentativa, setTentativa] = useState(0)

  const [tipo, setTipo] = useState<TipoCategoria>('DESPESA')
  const [descricao, setDescricao] = useState('')
  const [digitos, setDigitos] = useState('')
  const [categoriaId, setCategoriaId] = useState<string | null>(null)
  const [primeiroVencimento, setPrimeiroVencimento] = useState('')
  const [vencimentoSalvo, setVencimentoSalvo] = useState<string>()
  const [repeticao, setRepeticao] = useState<Repeticao>('MENSAL')
  const [parcelas, setParcelas] = useState('')
  const [meses, setMeses] = useState<string | null>(null)

  const [erros, setErros] = useState<ErrosDaConta>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false)
  const botaoCancelarExclusao = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (id === undefined) return
    let ativo = true
    buscarConta(id)
      .then((conta) => {
        if (!ativo) return
        setTipo(conta.categoria.tipo)
        setDescricao(conta.descricao)
        setDigitos(digitosDoValor(conta.valor))
        setCategoriaId(conta.categoria.id)
        setPrimeiroVencimento(conta.primeiroVencimento)
        setVencimentoSalvo(conta.primeiroVencimento)
        setRepeticao(conta.repeticao)
        setParcelas(conta.parcelas === null ? '' : String(conta.parcelas))
        setMeses(conta.meses === null ? null : String(conta.meses))
        setCarga({ situacao: 'pronto' })
      })
      .catch((erro: unknown) => {
        if (ativo) setCarga(cargaDoErro(erro))
      })
    return () => {
      ativo = false
    }
  }, [id, tentativa])

  // Ao abrir a confirmação, o foco vai para "Cancelar": um Enter sem querer não apaga nada.
  useEffect(() => {
    if (confirmandoExclusao) botaoCancelarExclusao.current?.focus()
  }, [confirmandoExclusao])

  function tentarDeNovo() {
    setCarga({ situacao: 'carregando' })
    setTentativa((n) => n + 1)
  }

  function voltarComAviso(aviso: string) {
    // `replace`: o "voltar" do celular não reabre uma conta que acabou de ser salva ou excluída.
    void navegar('/contas', { replace: true, state: { aviso } })
  }

  function trocarTipo(novo: TipoCategoria) {
    setTipo(novo)
    setCategoriaId(null) // as categorias de despesa e de receita são diferentes
  }

  /** O código do boleto preenche o valor e o vencimento que vierem nele (#306). Boleto é a pagar. */
  function preencherPeloBoleto({ centavos, vencimento }: BoletoLido) {
    if (tipo !== 'DESPESA') trocarTipo('DESPESA')
    if (centavos) setDigitos(centavos)
    if (vencimento) setPrimeiroVencimento(vencimento)
    setErros((anteriores) => ({
      ...anteriores,
      valor: centavos ? undefined : anteriores.valor,
      primeiroVencimento: vencimento
        ? undefined
        : anteriores.primeiroVencimento,
    }))
  }

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setErroGeral(null)
    const errosLocais = validarConta(
      {
        descricao,
        digitos,
        categoriaId,
        primeiroVencimento,
        repeticao,
        parcelas,
        meses,
      },
      hoje,
      vencimentoSalvo,
    )
    setErros(errosLocais)
    if (Object.keys(errosLocais).length > 0 || !categoriaId) return

    const conta: ContaEnviada = {
      descricao: descricao.trim(),
      valor: valorParaApi(digitos),
      categoriaId,
      primeiroVencimento,
      repeticao,
      parcelas:
        repeticao === 'PARCELADA'
          ? (numeroDeParcelas(parcelas) ?? undefined)
          : undefined,
      meses:
        repeticao === 'MENSAL' && meses !== null
          ? (mesesValidos(meses) ?? undefined)
          : undefined,
    }
    setEnviando(true)
    try {
      if (id === undefined) {
        await criarConta(conta)
        voltarComAviso('Conta criada.')
      } else {
        await atualizarConta(id, conta)
        voltarComAviso('Conta salva.')
      }
    } catch (erro) {
      tratarErro(erro)
      setEnviando(false)
    }
  }

  async function excluir() {
    if (id === undefined) return
    setErroGeral(null)
    setEnviando(true)
    try {
      await excluirConta(id)
      voltarComAviso('Conta excluída.')
    } catch (erro) {
      setConfirmandoExclusao(false)
      tratarErro(erro)
      setEnviando(false)
    }
  }

  function tratarErro(erro: unknown) {
    if (erro instanceof ErroDaApi && erro.erros.length > 0) {
      // A API recusou algum campo: a mensagem dela aparece embaixo do campo certo.
      setErros({
        descricao: erro.erroDoCampo('descricao'),
        valor: erro.erroDoCampo('valor'),
        categoriaId: erro.erroDoCampo('categoriaId'),
        primeiroVencimento: erro.erroDoCampo('primeiroVencimento'),
        parcelas: erro.erroDoCampo('parcelas'),
        meses: erro.erroDoCampo('meses'),
      })
      return
    }
    const carga = cargaDoErro(erro)
    if (carga.situacao === 'naoEncontrada') {
      // Foi excluída em outro aparelho enquanto esta tela estava aberta.
      setCarga(carga)
    } else if (carga.situacao === 'erro') {
      setErroGeral(carga.mensagem)
    }
  }

  const quantasVezes = numeroDeParcelas(parcelas)
  const ultima =
    repeticao === 'PARCELADA' &&
    primeiroVencimento &&
    quantasVezes !== null &&
    quantasVezes >= PARCELAS_MINIMAS &&
    quantasVezes <= PARCELAS_MAXIMAS
      ? ultimoVencimento(primeiroVencimento, quantasVezes)
      : null

  return (
    <>
      <Link to="/contas" className={editar.voltar}>
        <ChevronLeft aria-hidden="true" size={20} />
        Voltar para as Contas
      </Link>
      <CabecalhoPagina titulo={editando ? 'Editar conta' : 'Nova conta'} />

      {carga.situacao === 'carregando' && (
        <p className={lancamento.mensagem}>Carregando a conta…</p>
      )}

      {carga.situacao === 'naoEncontrada' && (
        <div className={editar.estado}>
          <p>Conta não encontrada. Ela pode ter sido excluída.</p>
          <Link to="/contas">Ir para as Contas</Link>
        </div>
      )}

      {carga.situacao === 'erro' && (
        <div className={editar.estado}>
          <p role="alert">{carga.mensagem}</p>
          <button
            type="button"
            className={lancamento.botaoSecundario}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {carga.situacao === 'pronto' && (
        <>
          <form className={lancamento.formulario} onSubmit={salvar} noValidate>
            {!editando && (
              <CampoDoBoleto hoje={hoje} aoLer={preencherPeloBoleto} />
            )}

            <div
              className={lancamento.alternador}
              role="group"
              aria-label="Tipo da conta"
            >
              <button
                type="button"
                className={lancamento.opcaoDoAlternador}
                aria-pressed={tipo === 'DESPESA'}
                onClick={() => trocarTipo('DESPESA')}
              >
                A pagar
              </button>
              <button
                type="button"
                className={lancamento.opcaoDoAlternador}
                aria-pressed={tipo === 'RECEITA'}
                onClick={() => trocarTipo('RECEITA')}
              >
                A receber
              </button>
            </div>

            <div className={lancamento.grupo}>
              <label htmlFor="descricao" className={lancamento.rotulo}>
                Descrição
              </label>
              <input
                id="descricao"
                className={lancamento.campo}
                placeholder={
                  tipo === 'DESPESA' ? 'Ex.: Aluguel' : 'Ex.: Salário'
                }
                maxLength={TAMANHO_MAXIMO_DA_DESCRICAO}
                value={descricao}
                onChange={(evento) => setDescricao(evento.target.value)}
                aria-invalid={erros.descricao ? true : undefined}
                aria-describedby={
                  erros.descricao ? 'erro-descricao' : undefined
                }
              />
              {erros.descricao && (
                <p id="erro-descricao" className={lancamento.erroDoCampo}>
                  {erros.descricao}
                </p>
              )}
            </div>

            <CampoValor
              digitos={digitos}
              aoMudar={setDigitos}
              erro={erros.valor}
            />

            <div className={lancamento.grupo}>
              <label htmlFor="vencimento" className={lancamento.rotulo}>
                {repeticao === 'NAO_REPETE'
                  ? 'Vencimento'
                  : 'Primeiro vencimento'}
              </label>
              <input
                id="vencimento"
                type="date"
                className={lancamento.campo}
                value={primeiroVencimento}
                // Na edição, um vencimento antigo continua valendo (a API só confere se mudar).
                min={
                  vencimentoSalvo && vencimentoSalvo < minimo
                    ? undefined
                    : minimo
                }
                max={maximo}
                onChange={(evento) =>
                  setPrimeiroVencimento(evento.target.value)
                }
                aria-invalid={erros.primeiroVencimento ? true : undefined}
                aria-describedby={
                  erros.primeiroVencimento ? 'erro-vencimento' : undefined
                }
              />
              {erros.primeiroVencimento && (
                <p id="erro-vencimento" className={lancamento.erroDoCampo}>
                  {erros.primeiroVencimento}
                </p>
              )}
            </div>

            <EscolhaDeCategoria
              estado={categorias}
              tipo={tipo}
              selecionada={categoriaId}
              aoEscolher={setCategoriaId}
              aoTentarDeNovo={recarregarCategorias}
              erro={erros.categoriaId}
            />

            <fieldset className={lancamento.grupo}>
              <legend className={lancamento.rotulo}>Repete?</legend>
              <div className={styles.opcoesDaRepeticao}>
                {REPETICOES.map((opcao) => (
                  <label key={opcao.valor} className={styles.opcaoDaRepeticao}>
                    <input
                      type="radio"
                      name="repeticao"
                      value={opcao.valor}
                      checked={repeticao === opcao.valor}
                      onChange={() => setRepeticao(opcao.valor)}
                    />
                    {opcao.rotulo}
                  </label>
                ))}
              </div>
            </fieldset>

            {repeticao === 'MENSAL' && (
              <PorQuantoTempo
                meses={meses}
                aoMudar={(novo) => {
                  setMeses(novo)
                  setErros((anteriores) => ({
                    ...anteriores,
                    meses: undefined,
                  }))
                }}
                primeiroVencimento={primeiroVencimento}
                centavos={Number(digitos)}
                erro={erros.meses}
              />
            )}

            {repeticao === 'PARCELADA' && (
              <div className={lancamento.grupo}>
                <div className={styles.linhaDasParcelas}>
                  <label htmlFor="parcelas" className={lancamento.rotulo}>
                    Em quantas vezes?
                  </label>
                  <input
                    id="parcelas"
                    className={`${lancamento.campo} ${styles.campoDasParcelas}`}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={3}
                    value={parcelas}
                    onChange={(evento) =>
                      setParcelas(evento.target.value.replace(/\D/g, ''))
                    }
                    aria-invalid={erros.parcelas ? true : undefined}
                    aria-describedby={
                      [
                        ultima ? 'ultima-parcela' : '',
                        erros.parcelas ? 'erro-parcelas' : '',
                      ]
                        .filter(Boolean)
                        .join(' ') || undefined
                    }
                  />
                  {ultima && (
                    <span id="ultima-parcela" className={styles.ultimaParcela}>
                      Última: {formatarData(ultima)}
                    </span>
                  )}
                </div>
                {erros.parcelas && (
                  <p id="erro-parcelas" className={lancamento.erroDoCampo}>
                    {erros.parcelas}
                  </p>
                )}
              </div>
            )}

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
              {enviando && !confirmandoExclusao
                ? 'Salvando…'
                : editando
                  ? 'Salvar alterações'
                  : 'Salvar conta'}
            </button>
          </form>

          {editando && (
            <section className={editar.exclusao} aria-label="Excluir conta">
              {confirmandoExclusao ? (
                <>
                  <p className={editar.pergunta}>
                    Excluir esta conta? Os lançamentos que ela já gerou
                    continuam no Mês.
                  </p>
                  <div className={formulario.botoes}>
                    <button
                      ref={botaoCancelarExclusao}
                      type="button"
                      className={formulario.botaoSecundario}
                      onClick={() => setConfirmandoExclusao(false)}
                      disabled={enviando}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className={formulario.botaoPerigo}
                      onClick={() => void excluir()}
                      disabled={enviando}
                    >
                      {enviando ? 'Excluindo…' : 'Excluir'}
                    </button>
                  </div>
                </>
              ) : (
                <div className={formulario.botoes}>
                  <button
                    type="button"
                    className={formulario.botaoPerigo}
                    onClick={() => setConfirmandoExclusao(true)}
                    disabled={enviando}
                  >
                    Excluir conta
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </>
  )
}

/** O que a tela mostra quando falha falar com a API. */
function cargaDoErro(erro: unknown): Carga {
  // 404: não existe ou é de outra pessoa; a API não diferencia, de propósito (ADR-0026).
  if (erro instanceof ErroDaApi && erro.status === 404) {
    return { situacao: 'naoEncontrada' }
  }
  return { situacao: 'erro', mensagem: mensagemDoErro(erro) }
}
