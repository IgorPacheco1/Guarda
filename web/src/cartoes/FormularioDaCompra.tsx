import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ErroDaApi } from '../api/cliente.ts'
import { atualizarCompra, buscarCompra, excluirCompra } from '../api/compras.ts'
import type { Compra } from '../api/tipos.ts'
import { useCategorias } from '../categorias/useCategorias.ts'
import formulario from '../componentes/Formulario.module.css'
import { hoje as calcularHoje, ontem } from '../formatacao/datas.ts'
import { CampoValor } from '../lancamento/CampoValor.tsx'
import editar from '../lancamento/Editar.module.css'
import { EscolhaDeCategoria } from '../lancamento/EscolhaDeCategoria.tsx'
import { EscolhaDeData } from '../lancamento/EscolhaDeData.tsx'
import lancamento from '../lancamento/Lancamento.module.css'
import {
  TAMANHO_MAXIMO_DA_DESCRICAO,
  validarLancamento,
  type ErrosDoLancamento,
} from '../lancamento/validacao.ts'
import { valorParaApi } from '../lancamento/valor.ts'
import { faturaDaCompra, vencimentoDaFatura } from './ciclo.ts'
import { mensagemDoErro } from './conexao.ts'
import { EscolhaDeParcelas } from './EscolhaDeParcelas.tsx'
import { EscolhaDoCartao } from './EscolhaDoCartao.tsx'
import { diaEMes } from './faturas.ts'
import { faturasPossiveis } from './faturasPossiveis.ts'
import { erroDasParcelas, explicarCompra } from './parcelas.ts'
import { useCartoes } from './useCartoes.ts'

type Props = {
  compraId: string
  /** Salvou ou excluiu: a tela volta para a lista com este aviso. */
  aoTerminar: (aviso: string) => void
}

/**
 * Edita ou exclui uma compra inteira no cartão (#407), com todas as parcelas: valor total, categoria,
 * data, descrição, cartão, parcelas e a fatura em que ela entra.
 */
export function FormularioDaCompra({ compraId, aoTerminar }: Props) {
  const [compra, setCompra] = useState<Compra | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let ativo = true
    buscarCompra(compraId)
      .then((recebida) => {
        if (ativo) setCompra(recebida)
      })
      .catch((falha: unknown) => {
        if (ativo) setErro(mensagemDoErro(falha))
      })
    return () => {
      ativo = false
    }
  }, [compraId, tentativa])

  if (erro) {
    return (
      <div className={editar.estado}>
        <p role="alert">{erro}</p>
        <button
          type="button"
          className={lancamento.botaoSecundario}
          onClick={() => {
            setErro(null)
            setTentativa((n) => n + 1)
          }}
        >
          Tentar de novo
        </button>
      </div>
    )
  }
  if (!compra) {
    return <p className={lancamento.mensagem}>Carregando a compra…</p>
  }
  return <CamposDaCompra compra={compra} aoTerminar={aoTerminar} />
}

function CamposDaCompra({
  compra,
  aoTerminar,
}: {
  compra: Compra
  aoTerminar: (aviso: string) => void
}) {
  const { estado: categorias, tentarDeNovo } = useCategorias()
  // Os em uso e, se a compra é de um arquivado, ele também: senão ela pareceria sem cartão.
  const cartoes = useCartoes().filter(
    (cartao) => !cartao.arquivado || cartao.id === compra.cartaoId,
  )
  const { tipo } = compra.categoria

  const [digitos, setDigitos] = useState(String(Math.round(compra.valor * 100)))
  const [categoriaId, setCategoriaId] = useState<string | null>(
    compra.categoria.id,
  )
  const [data, setData] = useState(compra.data)
  const [descricao, setDescricao] = useState(compra.descricao ?? '')
  const [cartaoId, setCartaoId] = useState(compra.cartaoId)
  const [parcelas, setParcelas] = useState(compra.totalDeParcelas)
  /** A escolhida na lista; `null` deixa a que sai da data e do cartão. */
  const [faturaEscolhida, setFaturaEscolhida] = useState<string | null>(null)

  const [erros, setErros] = useState<ErrosDoLancamento>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const botaoCancelar = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (confirmando) botaoCancelar.current?.focus()
  }, [confirmando])

  const hoje = calcularHoje()
  const cartao = cartoes.find((c) => c.id === cartaoId)
  const mesmaDataECartao = data === compra.data && cartaoId === compra.cartaoId
  const gravada = mesmaDataECartao ? compra.fatura : null
  const fatura =
    faturaEscolhida ??
    gravada ??
    (cartao && data ? faturaDaCompra(cartao, data) : null)
  const erroParcelas = erroDasParcelas(Number(digitos), parcelas)

  async function enviar(pedido: () => Promise<unknown>, aviso: string) {
    setErroGeral(null)
    setEnviando(true)
    try {
      await pedido()
      aoTerminar(aviso)
    } catch (falha) {
      setConfirmando(false)
      setEnviando(false)
      if (falha instanceof ErroDaApi && falha.erros.length > 0) {
        setErros({
          valor: falha.erroDoCampo('valor'),
          categoriaId: falha.erroDoCampo('categoriaId'),
          data: falha.erroDoCampo('data'),
          descricao: falha.erroDoCampo('descricao'),
        })
        // Os campos que não têm lugar próprio aparecem no aviso geral.
        setErroGeral(
          falha.erroDoCampo('cartaoId') ??
            falha.erroDoCampo('parcelas') ??
            falha.erroDoCampo('fatura') ??
            null,
        )
      } else {
        setErroGeral(mensagemDoErro(falha))
      }
    }
  }

  function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const errosLocais = validarLancamento(
      { digitos, categoriaId, data, descricao },
      hoje,
    )
    // Uma compra antiga continua podendo ser corrigida: a API só confere a data se ela mudar.
    if (data === compra.data) delete errosLocais.data
    setErros(errosLocais)
    if (Object.keys(errosLocais).length > 0 || !categoriaId || erroParcelas) {
      return
    }
    void enviar(
      () =>
        atualizarCompra(compra.id, {
          cartaoId,
          valor: valorParaApi(digitos),
          data,
          descricao: descricao.trim() || undefined,
          categoriaId,
          parcelas,
          fatura: fatura ?? undefined,
        }),
      'Compra salva.',
    )
  }

  return (
    <>
      <form className={lancamento.formulario} onSubmit={salvar} noValidate>
        <CampoValor
          digitos={digitos}
          aoMudar={setDigitos}
          erro={erros.valor}
          rotulo={parcelas > 1 ? 'Valor total' : 'Valor'}
        />
        <EscolhaDeCategoria
          estado={categorias}
          tipo={tipo}
          selecionada={categoriaId}
          aoEscolher={setCategoriaId}
          aoTentarDeNovo={tentarDeNovo}
          erro={erros.categoriaId}
        />
        <EscolhaDeData
          data={data}
          hoje={hoje}
          ontem={ontem()}
          aoMudar={(nova) => {
            setData(nova)
            setFaturaEscolhida(null)
          }}
          erro={erros.data}
        />
        <div className={lancamento.grupo}>
          <label htmlFor="descricao" className={lancamento.rotulo}>
            Descrição (opcional)
          </label>
          <input
            id="descricao"
            className={lancamento.campo}
            maxLength={TAMANHO_MAXIMO_DA_DESCRICAO}
            value={descricao}
            onChange={(evento) => setDescricao(evento.target.value)}
          />
        </div>

        {cartoes.length > 0 && (
          <EscolhaDoCartao
            titulo="Cartão"
            cartoes={cartoes}
            escolhido={cartaoId}
            aoEscolher={(novo) => {
              if (novo === null) return
              setCartaoId(novo)
              setFaturaEscolhida(null)
            }}
          />
        )}
        {tipo === 'DESPESA' && (
          <EscolhaDeParcelas
            parcelas={parcelas}
            aoMudar={setParcelas}
            centavos={Number(digitos)}
            explicacao={
              compra.totalDeParcelas > 1
                ? 'Mudar o valor ou as parcelas divide a compra de novo, com todas elas.'
                : cartao && data
                  ? explicarCompra(cartao, data, Number(digitos), parcelas)
                  : ''
            }
            erro={erroParcelas}
          />
        )}
        {cartao && data && fatura && (
          <div className={lancamento.grupo}>
            <label htmlFor="fatura" className={lancamento.rotulo}>
              {parcelas > 1 ? 'Fatura da primeira parcela' : 'Fatura'}
            </label>
            <select
              id="fatura"
              className={lancamento.campo}
              value={fatura}
              onChange={(evento) => setFaturaEscolhida(evento.target.value)}
              aria-describedby="dica-fatura"
            >
              {faturasPossiveis(cartao, data, gravada).map((mes) => (
                <option key={mes} value={mes}>
                  Vence em {diaEMes(vencimentoDaFatura(cartao, mes))}
                </option>
              ))}
            </select>
            <p id="dica-fatura" className={lancamento.mensagem}>
              Mude se o banco pôs a compra em outra fatura.
            </p>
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
          {enviando && !confirmando ? 'Salvando…' : 'Salvar alterações'}
        </button>
      </form>

      <section className={editar.exclusao} aria-label="Excluir compra">
        {confirmando ? (
          <>
            <p className={editar.pergunta}>
              {compra.totalDeParcelas > 1
                ? 'Excluir a compra inteira, com todas as parcelas? Não dá para desfazer.'
                : 'Excluir esta compra? Não dá para desfazer.'}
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
                onClick={() =>
                  void enviar(
                    () => excluirCompra(compra.id),
                    'Compra excluída.',
                  )
                }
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
              onClick={() => setConfirmando(true)}
              disabled={enviando}
            >
              {compra.totalDeParcelas > 1
                ? 'Excluir a compra inteira'
                : 'Excluir compra'}
            </button>
          </div>
        )}
      </section>
    </>
  )
}
