import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { ErroDaApi } from '../api/cliente.ts'
import { excluirCompra } from '../api/compras.ts'
import type { Categoria, Cartao, TipoCategoria } from '../api/tipos.ts'
import { excluirTransacao } from '../api/transacoes.ts'
import { faturaDaCompra, vencimentoDaFatura } from '../cartoes/ciclo.ts'
import { EscolhaDeParcelas } from '../cartoes/EscolhaDeParcelas.tsx'
import { EscolhaDoCartao } from '../cartoes/EscolhaDoCartao.tsx'
import {
  dividirEmParcelas,
  erroDasParcelas,
  explicarCompra,
} from '../cartoes/parcelas.ts'
import { useCartoes } from '../cartoes/useCartoes.ts'
import { useCategorias } from '../categorias/useCategorias.ts'
import { Aviso, type DadosDoAviso } from '../componentes/Aviso.tsx'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { AvisoDePendentes } from '../fila/AvisoDePendentes.tsx'
import { lerFila, tirarDaFila } from '../fila/banco.ts'
import { lancarCompraOuGuardar, lancarOuGuardar } from '../fila/envio.ts'
import { pedirEnvioEmSegundoPlano } from '../fila/segundoPlano.ts'
import { useFila } from '../fila/useFila.ts'
import {
  hoje as calcularHoje,
  ontem as calcularOntem,
} from '../formatacao/datas.ts'
import {
  Confirmacao,
  type DadosDaConfirmacao,
} from '../lancamento/Confirmacao.tsx'
import { DetalhesDoLancamento } from '../lancamento/DetalhesDoLancamento.tsx'
import { GradeDeCategorias } from '../lancamento/GradeDeCategorias.tsx'
import { gerarId } from '../lancamento/id.ts'
import styles from '../lancamento/Lancamento.module.css'
import { tipoPedido } from '../lancamento/tipoPedido.ts'
import { useTecladoFisico } from '../lancamento/useTecladoFisico.ts'
import { VisorDoValor } from '../lancamento/VisorDoValor.tsx'
import {
  validarLancamento,
  type ErrosDoLancamento,
} from '../lancamento/validacao.ts'
import {
  apagarDigito,
  digitarTecla,
  valorParaApi,
} from '../lancamento/valor.ts'
import {
  lerFormaDePagar,
  salvarFormaDePagar,
} from '../preferencias/formaDePagar.ts'

/**
 * Tela de lançamento rápido (#28), no jeito de uma calculadora (#187): digita o valor com o
 * teclado do celular (#216), toca na categoria e no botão. O tipo começa em Despesa (ou no que o
 * endereço pedir, `?tipo=receita`, #311) e a data em Hoje. Depois de
 * lançar, uma confirmação mostra o que foi feito, com "Lançar outra" e "Desfazer".
 *
 * Quem tem cartão de crédito vê também "Como você pagou?" (#407), começando na última forma usada neste
 * aparelho. Sem cartão, a tela não ganha nada a mais.
 */
export function LancarPagina() {
  // As mais usadas primeiro (#97): a categoria de sempre aparece logo, sem procurar na lista.
  // Com cópia no aparelho, para dar para lançar sem internet (#100).
  const { estado: categorias, tentarDeNovo } = useCategorias('USO', {
    copiaNoAparelho: true,
  })
  const fila = useFila()
  const formulario = useRef<HTMLFormElement>(null)
  const visor = useRef<HTMLInputElement>(null)

  // Os atalhos do ícone do app abrem o Lançar já no tipo (#311): /?tipo=receita.
  const [parametros] = useSearchParams()
  const pedido = tipoPedido(parametros.get('tipo'))
  const [tipo, setTipo] = useState<TipoCategoria>(pedido ?? 'DESPESA')
  const [digitos, setDigitos] = useState('')
  const [categoriaId, setCategoriaId] = useState<string | null>(null)
  // Atalho tocado com o app já aberto no Lançar: o endereço muda, e o tipo acompanha.
  const [pedidoAtendido, setPedidoAtendido] = useState(pedido)
  if (pedido !== pedidoAtendido) {
    setPedidoAtendido(pedido)
    if (pedido) {
      setTipo(pedido)
      setCategoriaId(null)
    }
  }
  const [data, setData] = useState(() => calcularHoje())
  const [descricao, setDescricao] = useState('')
  /**
   * Id deste lançamento, gerado no aparelho. Ele só muda depois de um envio bem-sucedido:
   * se o envio falhar e a pessoa tentar de novo, vai o mesmo id, e a API não duplica (#19).
   */
  const [id, setId] = useState(() => gerarId())

  const cartoes = useCartoes().filter((cartao) => !cartao.arquivado)
  // "Lançar compra neste cartão", na tela da fatura (#408), já traz o cartão escolhido no endereço.
  const [pagoCom, setPagoCom] = useState(
    () => parametros.get('cartao') ?? lerFormaDePagar(),
  )
  // O estorno é raro: a receita sempre começa fora do cartão, e não na última forma de pagar.
  const [estornoEm, setEstornoEm] = useState<string | null>(null)
  const [parcelas, setParcelas] = useState(1)
  const despesa = tipo === 'DESPESA'
  // Um cartão guardado que foi arquivado ou excluído não é achado: volta a ser fora do cartão.
  const cartao = cartoes.find((c) => c.id === (despesa ? pagoCom : estornoEm))
  const vezes = despesa ? parcelas : 1
  const erroParcelas = cartao
    ? erroDasParcelas(Number(digitos), vezes)
    : undefined

  const [erros, setErros] = useState<ErrosDoLancamento>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [confirmacao, setConfirmacao] = useState<DadosDaConfirmacao | null>(
    null,
  )
  const [desfazendo, setDesfazendo] = useState(false)
  const [aviso, setAviso] = useState<DadosDoAviso | null>(null)
  const fecharAviso = useCallback(() => setAviso(null), [])

  const hoje = calcularHoje()
  const ontem = calcularOntem()
  const nomeDoTipo = tipo === 'DESPESA' ? 'despesa' : 'receita'

  const digitar = (tecla: string) => setDigitos((d) => digitarTecla(d, tecla))
  const apagar = () => setDigitos(apagarDigito)

  // No computador, o teclado físico digita o valor mesmo com o foco fora do campo (por exemplo,
  // depois de clicar numa categoria). Só vale com o formulário na tela (na confirmação, as teclas
  // são dos botões) e fora do envio (um Enter a mais não manda o lançamento duas vezes).
  useTecladoFisico(confirmacao === null && !enviando, {
    aoDigitar: digitar,
    aoApagar: apagar,
    aoConfirmar: () => formulario.current?.requestSubmit(),
  })

  // Voltando da confirmação, o foco vai para o valor: dá para digitar o próximo direto.
  const voltarAoValor = useRef(false)
  useEffect(() => {
    if (confirmacao === null && voltarAoValor.current) {
      voltarAoValor.current = false
      visor.current?.focus()
    }
  }, [confirmacao])

  function voltarAoFormulario() {
    voltarAoValor.current = true
    setConfirmacao(null)
  }

  function trocarTipo(novo: TipoCategoria) {
    setTipo(novo)
    setCategoriaId(null) // as categorias de despesa e de receita são diferentes
  }

  /**
   * Com conexão, exclui no servidor. Sem conexão, tira da fila do aparelho; mas, se a fila já
   * tiver sido enviada nesse meio-tempo (a internet voltou), o lançamento está no servidor e é
   * excluído lá.
   */
  async function desfazer(lancado: DadosDaConfirmacao) {
    setDesfazendo(true)
    try {
      const naFila =
        lancado.situacao === 'guardado' &&
        (await lerFila()).some((guardado) => guardado.id === lancado.id)
      if (naFila) {
        await tirarDaFila(lancado.id)
        await fila.recarregar()
      } else if (lancado.compra) {
        await excluirCompra(lancado.id)
      } else {
        await excluirTransacao(lancado.id)
      }
      voltarAoFormulario()
      setAviso({ mensagem: 'Lançamento desfeito.' })
    } catch (erro) {
      setAviso({
        mensagem:
          erro instanceof ErroDaApi
            ? erro.detalhe
            : 'Não foi possível desfazer o lançamento.',
      })
    } finally {
      setDesfazendo(false)
    }
  }

  async function lancar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setErroGeral(null)

    const errosLocais = validarLancamento(
      { digitos, categoriaId, data, descricao },
      hoje,
    )
    setErros(errosLocais)
    const categoria =
      categorias.situacao === 'pronto'
        ? categorias.categorias.find((c) => c.id === categoriaId)
        : undefined
    if (Object.keys(errosLocais).length > 0 || !categoria || erroParcelas) {
      return
    }

    setEnviando(true)
    try {
      if (cartao) {
        await lancarNoCartao(cartao, categoria)
        return
      }
      const resultado = await lancarOuGuardar({
        id,
        valor: valorParaApi(digitos),
        data,
        descricao: descricao.trim() || undefined,
        categoriaId: categoria.id,
      })
      setConfirmacao({
        situacao: resultado.situacao,
        id,
        valor: valorParaApi(digitos),
        data,
        categoria,
      })
      vibrar()
      await depoisDeLancar(resultado.situacao)
    } catch (erro) {
      tratarErro(erro)
    } finally {
      setEnviando(false)
    }
  }

  async function depoisDeLancar(situacao: 'enviado' | 'guardado') {
    if (situacao === 'enviado') {
      // Já que há conexão, aproveita para enviar o que estava esperando no aparelho.
      if (fila.pendentes.length > 0) void fila.enviarAgora()
    } else {
      // Sem internet: ficou guardado no aparelho e vai sozinho quando a conexão voltar (#100).
      void pedirEnvioEmSegundoPlano()
      await fila.recarregar()
    }
    prepararOProximo()
  }

  /** Mantém o tipo, a data e a forma de pagar, limpa o resto e gera um id novo. */
  function prepararOProximo() {
    setDigitos('')
    setCategoriaId(null)
    setDescricao('')
    setParcelas(1)
    setId(gerarId())
  }

  /**
   * A compra no cartão (#407): um lançamento por parcela, criados juntos pela API. Sem internet, vai para a
   * fila como os outros (#411), e a tela mostra a conta que a API vai fazer.
   */
  async function lancarNoCartao(cartao: Cartao, categoria: Categoria) {
    const resultado = await lancarCompraOuGuardar(
      {
        id,
        valor: valorParaApi(digitos),
        data,
        descricao: descricao.trim() || undefined,
        categoriaId: categoria.id,
      },
      {
        cartaoId: cartao.id,
        apelido: cartao.apelido,
        cor: cartao.cor,
        parcelas: vezes,
      },
    )
    const lancada =
      resultado.situacao === 'enviado' ? resultado.compra : undefined
    setConfirmacao({
      situacao: resultado.situacao,
      id,
      valor: lancada?.valor ?? valorParaApi(digitos),
      data,
      categoria,
      compra: {
        apelido: cartao.apelido,
        parcelas: vezes,
        valorDaPrimeira:
          lancada?.parcelas[0].valor ??
          dividirEmParcelas(Number(digitos), vezes).primeira / 100,
        vencimento: vencimentoDaFatura(
          cartao,
          lancada?.fatura ?? faturaDaCompra(cartao, data),
        ),
      },
    })
    vibrar()
    await depoisDeLancar(resultado.situacao)
  }

  function escolherForma(cartaoId: string | null) {
    if (!despesa) {
      setEstornoEm(cartaoId)
      return
    }
    setPagoCom(cartaoId)
    salvarFormaDePagar(cartaoId)
  }

  function tratarErro(erro: unknown) {
    if (!(erro instanceof ErroDaApi)) {
      setErroGeral('Algo deu errado. Tente de novo.')
      return
    }
    if (erro.erros.length > 0) {
      // A API recusou algum campo: a mensagem dela aparece embaixo do campo certo.
      setErros({
        valor: erro.erroDoCampo('valor'),
        categoriaId: erro.erroDoCampo('categoriaId'),
        data: erro.erroDoCampo('data'),
        descricao: erro.erroDoCampo('descricao'),
      })
      return
    }
    if (erro.status === 409) {
      // O mesmo id já foi gravado com outros dados (por exemplo, um envio anterior chegou ao
      // servidor e depois o valor foi mudado). Um id novo deixa lançar estes dados.
      setId(gerarId())
      setErroGeral(
        'Um lançamento anterior com outros dados já foi registrado. Confira na tela do Mês antes de lançar de novo.',
      )
      return
    }
    // Outros erros: o id continua o mesmo, então tentar de novo é seguro. (Sem conexão o
    // lançamento nem chega aqui: vai para a fila do aparelho.)
    setErroGeral(erro.detalhe)
  }

  /** O botão diz o que falta (#187), em vez de só ficar apagado sem explicar por quê. */
  const pronto = digitos !== '' && categoriaId !== null
  const textoDoBotao = enviando
    ? 'Lançando…'
    : digitos === ''
      ? 'Digite o valor'
      : categoriaId === null
        ? 'Escolha a categoria'
        : `Lançar ${nomeDoTipo}`

  return (
    <>
      <CabecalhoPagina titulo="Lançar" />
      <AvisoDePendentes fila={fila} />

      {confirmacao ? (
        <Confirmacao
          dados={confirmacao}
          hoje={hoje}
          ontem={ontem}
          desfazendo={desfazendo}
          aoLancarOutra={voltarAoFormulario}
          aoDesfazer={() => void desfazer(confirmacao)}
        />
      ) : (
        <form
          ref={formulario}
          className={styles.formulario}
          onSubmit={lancar}
          noValidate
        >
          <div
            className={styles.alternador}
            role="group"
            aria-label="Tipo do lançamento"
          >
            <button
              type="button"
              className={styles.opcaoDoAlternador}
              aria-pressed={tipo === 'DESPESA'}
              onClick={() => trocarTipo('DESPESA')}
            >
              Despesa
            </button>
            <button
              type="button"
              className={styles.opcaoDoAlternador}
              aria-pressed={tipo === 'RECEITA'}
              onClick={() => trocarTipo('RECEITA')}
            >
              Receita
            </button>
          </div>

          <VisorDoValor
            ref={visor}
            digitos={digitos}
            aoMudar={setDigitos}
            erro={erros.valor}
          />

          <GradeDeCategorias
            estado={categorias}
            tipo={tipo}
            selecionada={categoriaId}
            aoEscolher={setCategoriaId}
            aoTentarDeNovo={tentarDeNovo}
            erro={erros.categoriaId}
          />

          {cartoes.length > 0 && (
            <EscolhaDoCartao
              titulo={despesa ? 'Como você pagou?' : 'Onde entrou?'}
              semCartao={
                despesa ? 'Dinheiro, Pix ou débito' : 'Conta, Pix ou dinheiro'
              }
              cartoes={
                despesa
                  ? cartoes
                  : cartoes.map((c) => ({
                      ...c,
                      apelido: `Estorno no ${c.apelido}`,
                    }))
              }
              escolhido={cartao?.id ?? null}
              aoEscolher={escolherForma}
            />
          )}
          {cartao &&
            (despesa ? (
              <EscolhaDeParcelas
                parcelas={parcelas}
                aoMudar={setParcelas}
                centavos={Number(digitos)}
                explicacao={explicarCompra(
                  cartao,
                  data,
                  Number(digitos),
                  parcelas,
                )}
                erro={erroParcelas}
              />
            ) : (
              <p className={styles.mensagem}>
                O estorno abate do total da fatura.
              </p>
            ))}

          <DetalhesDoLancamento
            data={data}
            hoje={hoje}
            ontem={ontem}
            aoMudarData={setData}
            descricao={descricao}
            aoMudarDescricao={setDescricao}
            erros={{ data: erros.data, descricao: erros.descricao }}
          />

          {erroGeral && (
            <p className={styles.erroGeral} role="alert">
              {erroGeral}
            </p>
          )}

          <button
            type="submit"
            className={
              pronto
                ? styles.botaoPrincipal
                : `${styles.botaoPrincipal} ${styles.botaoIncompleto}`
            }
            disabled={enviando}
          >
            {textoDoBotao}
          </button>
        </form>
      )}

      {aviso && <Aviso {...aviso} aoFechar={fecharAviso} />}
    </>
  )
}

/** Uma vibração curta ao lançar, nos celulares que têm (Android). No iPhone não existe. */
function vibrar() {
  if ('vibrate' in navigator) navigator.vibrate(30)
}
