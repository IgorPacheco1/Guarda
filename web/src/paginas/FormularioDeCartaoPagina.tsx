import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  arquivarCartao,
  atualizarCartao,
  buscarCartao,
  criarCartao,
  excluirCartao,
} from '../api/cartoes.ts'
import { ErroDaApi } from '../api/cliente.ts'
import type { Cartao, CartaoEnviado } from '../api/tipos.ts'
import styles from '../cartoes/Cartoes.module.css'
import { faturaDaCompra, vencimentoDaFatura } from '../cartoes/ciclo.ts'
import { mensagemDoErro } from '../cartoes/conexao.ts'
import { diaEMes } from '../cartoes/faturas.ts'
import {
  diaValido,
  TAMANHO_MAXIMO_DO_APELIDO,
  validarCartao,
  type ErrosDoCartao,
} from '../cartoes/validacao.ts'
import {
  CORES_DE_CATEGORIA,
  nomeDaCor,
  type CorDeCategoria,
} from '../categorias/aparencia.ts'
import categorias from '../categorias/Categorias.module.css'
import { classeDaCor } from '../categorias/corDaCategoria.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import formulario from '../componentes/Formulario.module.css'
import { hoje as calcularHoje } from '../formatacao/datas.ts'
import { cursorNoFim } from '../lancamento/cursorNoFim.ts'
import editar from '../lancamento/Editar.module.css'
import lancamento from '../lancamento/Lancamento.module.css'
import {
  digitosDoCampo,
  formatarDigitos,
  valorParaApi,
} from '../lancamento/valor.ts'

type Carga =
  | { situacao: 'carregando' }
  | { situacao: 'pronto' }
  | { situacao: 'naoEncontrado' }
  | { situacao: 'erro'; mensagem: string }

/** O que pede confirmação: tirar de uso ou apagar. */
type Confirmacao = 'arquivar' | 'excluir'

/**
 * Novo cartão (`/cartoes/novo`) e editar um cartão (`/cartoes/:id/editar`) (#406, protótipo 6 do M12).
 * Só o apelido, a cor, as duas datas e, se a pessoa quiser, o limite: o número do cartão nunca é
 * pedido. Enquanto ela escolhe as datas, um exemplo diz em que fatura entraria uma compra de hoje.
 *
 * Na edição, dá para arquivar (some das escolhas, e as compras ficam) e, sem compras, excluir.
 */
export function FormularioDeCartaoPagina() {
  const { id } = useParams()
  const editando = id !== undefined
  const navegar = useNavigate()

  const [carga, setCarga] = useState<Carga>({
    situacao: editando ? 'carregando' : 'pronto',
  })
  const [tentativa, setTentativa] = useState(0)
  const [salvo, setSalvo] = useState<Cartao | null>(null)

  const [apelido, setApelido] = useState('')
  const [cor, setCor] = useState<string>('roxo')
  const [diaFechamento, setDiaFechamento] = useState('')
  const [diaVencimento, setDiaVencimento] = useState('')
  const [limite, setLimite] = useState('')
  const [nasProximasContas, setNasProximasContas] = useState(true)

  const [erros, setErros] = useState<ErrosDoCartao>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState<Confirmacao | null>(null)
  const botaoCancelar = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (id === undefined) return
    let ativo = true
    buscarCartao(id)
      .then((cartao) => {
        if (!ativo) return
        setSalvo(cartao)
        setApelido(cartao.apelido)
        setCor(cartao.cor)
        setDiaFechamento(String(cartao.diaFechamento))
        setDiaVencimento(String(cartao.diaVencimento))
        setLimite(
          cartao.limite === null ? '' : String(Math.round(cartao.limite * 100)),
        )
        setNasProximasContas(cartao.nasProximasContas)
        setCarga({ situacao: 'pronto' })
      })
      .catch((erro: unknown) => {
        if (ativo) setCarga(cargaDoErro(erro))
      })
    return () => {
      ativo = false
    }
  }, [id, tentativa])

  // Ao abrir a confirmação, o foco vai para "Cancelar": um Enter sem querer não muda nada.
  useEffect(() => {
    if (confirmando) botaoCancelar.current?.focus()
  }, [confirmando])

  function tentarDeNovo() {
    setCarga({ situacao: 'carregando' })
    setTentativa((n) => n + 1)
  }

  function voltarComAviso(aviso: string) {
    void navegar('/cartoes', { replace: true, state: { aviso } })
  }

  /** Envia, mostrando o erro no lugar certo; se der certo, volta para a lista com o aviso. */
  async function enviar(pedido: () => Promise<unknown>, aviso: string) {
    setErroGeral(null)
    setEnviando(true)
    try {
      await pedido()
      voltarComAviso(aviso)
    } catch (erro) {
      setConfirmando(null)
      tratarErro(erro)
      setEnviando(false)
    }
  }

  function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setErroGeral(null)
    const errosLocais = validarCartao({ apelido, diaFechamento, diaVencimento })
    setErros(errosLocais)
    const fechamento = diaValido(diaFechamento)
    const vencimento = diaValido(diaVencimento)
    if (
      Object.keys(errosLocais).length > 0 ||
      fechamento === null ||
      vencimento === null
    ) {
      return
    }

    const cartao: CartaoEnviado = {
      apelido: apelido.trim(),
      cor,
      diaFechamento: fechamento,
      diaVencimento: vencimento,
      limite: limite ? valorParaApi(limite) : undefined,
      nasProximasContas,
    }
    void enviar(
      () =>
        id === undefined ? criarCartao(cartao) : atualizarCartao(id, cartao),
      id === undefined ? 'Cartão criado.' : 'Cartão salvo.',
    )
  }

  function tratarErro(erro: unknown) {
    if (erro instanceof ErroDaApi && erro.erros.length > 0) {
      // A API recusou algum campo: a mensagem dela aparece embaixo do campo certo.
      setErros({
        apelido: erro.erroDoCampo('apelido'),
        cor: erro.erroDoCampo('cor'),
        diaFechamento: erro.erroDoCampo('diaFechamento'),
        diaVencimento: erro.erroDoCampo('diaVencimento'),
        limite: erro.erroDoCampo('limite'),
      })
      return
    }
    const carga = cargaDoErro(erro)
    if (carga.situacao === 'naoEncontrado') {
      setCarga(carga)
    } else if (carga.situacao === 'erro') {
      setErroGeral(carga.mensagem)
    }
  }

  return (
    <>
      <Link to="/cartoes" className={editar.voltar}>
        <ChevronLeft aria-hidden="true" size={20} />
        Voltar para Cartões
      </Link>
      <CabecalhoPagina
        titulo={editando ? 'Editar cartão' : 'Novo cartão'}
        descricao="Só o apelido e as datas. O Guardá nunca pede o número do cartão, a validade nem o código."
      />

      {carga.situacao === 'carregando' && (
        <p className={lancamento.mensagem}>Carregando o cartão…</p>
      )}

      {carga.situacao === 'naoEncontrado' && (
        <div className={editar.estado}>
          <p>Cartão não encontrado. Ele pode ter sido excluído.</p>
          <Link to="/cartoes">Ir para Cartões</Link>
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
            <div className={lancamento.grupo}>
              <label htmlFor="apelido" className={lancamento.rotulo}>
                Apelido do cartão
              </label>
              <input
                id="apelido"
                className={lancamento.campo}
                placeholder="Ex.: Roxinho"
                // O navegador não deve oferecer o cartão guardado nele.
                autoComplete="off"
                maxLength={TAMANHO_MAXIMO_DO_APELIDO}
                value={apelido}
                onChange={(evento) => setApelido(evento.target.value)}
                aria-invalid={erros.apelido ? true : undefined}
                aria-describedby={erros.apelido ? 'erro-apelido' : undefined}
              />
              {erros.apelido && (
                <p id="erro-apelido" className={lancamento.erroDoCampo}>
                  {erros.apelido}
                </p>
              )}
            </div>

            <EscolhaDeCor cor={cor} aoEscolher={setCor} erro={erros.cor} />

            <div className={styles.dias}>
              <CampoDoDia
                id="fechamento"
                rotulo="Fecha no dia"
                valor={diaFechamento}
                aoMudar={setDiaFechamento}
                erro={erros.diaFechamento}
              />
              <CampoDoDia
                id="vencimento"
                rotulo="Vence no dia"
                valor={diaVencimento}
                aoMudar={setDiaVencimento}
                erro={erros.diaVencimento}
              />
            </div>
            <ExemploDaFatura
              fechamento={diaValido(diaFechamento)}
              vencimento={diaValido(diaVencimento)}
              temCompras={salvo?.temCompras ?? false}
            />

            <div className={lancamento.grupo}>
              <label htmlFor="limite" className={lancamento.rotulo}>
                Limite <span className={styles.opcional}>(opcional)</span>
              </label>
              <input
                id="limite"
                className={lancamento.campo}
                inputMode="numeric"
                autoComplete="off"
                placeholder="R$ 0,00"
                value={limite ? `R$ ${formatarDigitos(limite)}` : ''}
                onChange={(evento) =>
                  setLimite(digitosDoCampo(evento.target.value, limite))
                }
                onSelect={cursorNoFim}
                aria-invalid={erros.limite ? true : undefined}
                aria-describedby={
                  erros.limite ? 'dica-limite erro-limite' : 'dica-limite'
                }
              />
              <p id="dica-limite" className={lancamento.mensagem}>
                Serve para mostrar quanto você já usou.
              </p>
              {erros.limite && (
                <p id="erro-limite" className={lancamento.erroDoCampo}>
                  {erros.limite}
                </p>
              )}
            </div>

            <label className={styles.marcar}>
              <input
                type="checkbox"
                checked={nasProximasContas}
                onChange={(evento) =>
                  setNasProximasContas(evento.target.checked)
                }
              />
              Mostrar a fatura nas próximas contas do Mês
            </label>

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
              {enviando && !confirmando
                ? 'Salvando…'
                : editando
                  ? 'Salvar alterações'
                  : 'Salvar cartão'}
            </button>
          </form>

          {salvo && (
            <section
              className={editar.exclusao}
              aria-label="Arquivar ou excluir"
            >
              {confirmando ? (
                <>
                  <p className={editar.pergunta}>
                    {confirmando === 'arquivar'
                      ? 'Arquivar este cartão? Ele some das escolhas ao lançar, e as compras continuam no histórico. Dá para trazer de volta.'
                      : 'Excluir este cartão? Não dá para desfazer.'}
                  </p>
                  <div className={formulario.botoes}>
                    <button
                      ref={botaoCancelar}
                      type="button"
                      className={formulario.botaoSecundario}
                      onClick={() => setConfirmando(null)}
                      disabled={enviando}
                    >
                      Cancelar
                    </button>
                    {confirmando === 'arquivar' ? (
                      <button
                        type="button"
                        className={formulario.botaoPrincipal}
                        onClick={() =>
                          void enviar(
                            () => arquivarCartao(salvo.id, true),
                            'Cartão arquivado.',
                          )
                        }
                        disabled={enviando}
                      >
                        {enviando ? 'Arquivando…' : 'Arquivar'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={formulario.botaoPerigo}
                        onClick={() =>
                          void enviar(
                            () => excluirCartao(salvo.id),
                            'Cartão excluído.',
                          )
                        }
                        disabled={enviando}
                      >
                        {enviando ? 'Excluindo…' : 'Excluir'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className={formulario.botoes}>
                    {salvo.arquivado ? (
                      // Trazer de volta não perde nada: não precisa confirmar.
                      <button
                        type="button"
                        className={formulario.botaoSecundario}
                        onClick={() =>
                          void enviar(
                            () => arquivarCartao(salvo.id, false),
                            'Cartão de volta.',
                          )
                        }
                        disabled={enviando}
                      >
                        Trazer de volta
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={formulario.botaoSecundario}
                        onClick={() => setConfirmando('arquivar')}
                        disabled={enviando}
                      >
                        Arquivar cartão
                      </button>
                    )}
                    {!salvo.temCompras && (
                      <button
                        type="button"
                        className={formulario.botaoPerigo}
                        onClick={() => setConfirmando('excluir')}
                        disabled={enviando}
                      >
                        Excluir cartão
                      </button>
                    )}
                  </div>
                  {salvo.temCompras && (
                    <p className={lancamento.mensagem}>
                      Este cartão tem compras, então não dá para excluir.
                    </p>
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}
    </>
  )
}

function EscolhaDeCor({
  cor,
  aoEscolher,
  erro,
}: {
  cor: string
  aoEscolher: (cor: CorDeCategoria) => void
  erro?: string
}) {
  return (
    <fieldset className={lancamento.grupo}>
      <legend className={lancamento.rotulo}>Cor</legend>
      <div className={categorias.gradeDeCores}>
        {CORES_DE_CATEGORIA.map((opcao) => (
          <button
            key={opcao}
            type="button"
            className={`${categorias.opcaoDeCor} ${classeDaCor(opcao)}`}
            aria-label={nomeDaCor(opcao)}
            aria-pressed={cor === opcao}
            onClick={() => aoEscolher(opcao)}
          >
            <span className={categorias.amostraDaCor} />
          </button>
        ))}
      </div>
      {erro && <p className={lancamento.erroDoCampo}>{erro}</p>}
    </fieldset>
  )
}

function CampoDoDia({
  id,
  rotulo,
  valor,
  aoMudar,
  erro,
}: {
  id: string
  rotulo: string
  valor: string
  aoMudar: (valor: string) => void
  erro?: string
}) {
  return (
    <div className={lancamento.grupo}>
      <label htmlFor={id} className={lancamento.rotulo}>
        {rotulo}
      </label>
      <input
        id={id}
        className={lancamento.campo}
        inputMode="numeric"
        autoComplete="off"
        maxLength={2}
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value.replace(/\D/g, ''))}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `erro-${id} exemplo` : 'exemplo'}
      />
      {erro && (
        <p id={`erro-${id}`} className={lancamento.erroDoCampo}>
          {erro}
        </p>
      )}
    </div>
  )
}

/**
 * "Uma compra feita hoje, 29/12, entra na fatura que vence em 05/02.": mostra na hora se as datas estão
 * certas, sem a pessoa precisar entender de ciclo de fatura. `role="status"`: o leitor de tela ouve.
 */
function ExemploDaFatura({
  fechamento,
  vencimento,
  temCompras,
}: {
  fechamento: number | null
  vencimento: number | null
  temCompras: boolean
}) {
  const hoje = calcularHoje()
  let exemplo = ''
  if (fechamento !== null && vencimento !== null) {
    const ciclo = { diaFechamento: fechamento, diaVencimento: vencimento }
    const vence = vencimentoDaFatura(ciclo, faturaDaCompra(ciclo, hoje))
    exemplo = `Uma compra feita hoje, ${diaEMes(hoje)}, entra na fatura que vence em ${diaEMes(vence)}. `
  }
  return (
    <p id="exemplo" className={styles.exemplo} role="status">
      {exemplo}
      {temCompras
        ? 'Mudar as datas só vale para as próximas compras.'
        : 'As duas datas estão na sua fatura.'}
    </p>
  )
}

/** O que a tela mostra quando falha falar com a API. */
function cargaDoErro(erro: unknown): Carga {
  // 404: não existe ou é de outra pessoa; a API não diferencia, de propósito (ADR-0026).
  if (erro instanceof ErroDaApi && erro.status === 404) {
    return { situacao: 'naoEncontrado' }
  }
  return { situacao: 'erro', mensagem: mensagemDoErro(erro) }
}
