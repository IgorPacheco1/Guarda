import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { Link } from 'react-router'
import { ErroDaApi } from '../api/cliente.ts'
import { desfazerPagamento, pagarConta } from '../api/contas.ts'
import type { Transacao, Vencimento } from '../api/tipos.ts'
import formulario from '../componentes/Formulario.module.css'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { formatarData, somarAnos } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import { CampoValor } from '../lancamento/CampoValor.tsx'
import lancamento from '../lancamento/Lancamento.module.css'
import { valorParaApi } from '../lancamento/valor.ts'
import { mensagemDoErro } from './conexao.ts'
import styles from './Contas.module.css'
import { somarDias, textoDaRepeticao } from './vencimentos.ts'

type Props = {
  vencimento: Vencimento
  /** O próximo vencimento em aberto da mesma conta, para a folha dizer para quando ele fica. */
  proximo: string | null
  hoje: string
  /** Pagou: a tela fecha a folha, avisa e atualiza a lista. */
  aoPagar: (lancamento: Transacao) => void
  /** Desfez o pagamento (pela folha de um vencimento pago). */
  aoDesfazer: () => void
  /** O servidor já estava diferente da tela (pago em outro aparelho): a lista precisa ser atualizada. */
  aoDesatualizar: () => void
  aoFechar: () => void
}

/** Valor da API (99.9) para os dígitos do campo de valor ("9990"). */
function digitosDoValor(valor: number): string {
  return Math.round(valor * 100).toString()
}

/**
 * A folha de um vencimento (#307). Em aberto ou atrasado: pagar (ou receber) com o valor e a data
 * de verdade, que vira um lançamento no Mês. Já pago: o que foi pago, o lançamento gerado e
 * "Desfazer pagamento". Nas duas, "Editar conta".
 *
 * É um `<dialog>` aberto com `showModal()`, como a folha de categoria (#192): o resto da tela fica
 * inerte, Esc fecha e, ao fechar, o foco volta para a conta que abriu a folha.
 */
export function FolhaDoVencimento(props: Props) {
  const { vencimento, aoFechar } = props
  const folha = useRef<HTMLDialogElement>(null)
  const campoValor = useRef<HTMLInputElement>(null)
  const pago = vencimento.situacao === 'PAGA' && vencimento.pagamento !== null

  useEffect(() => {
    const quemAbriu = document.activeElement
    folha.current?.showModal()
    // Em aberto, o foco vai para o valor: é o que a pessoa mais muda (a conta de luz veio mais alta).
    campoValor.current?.focus()
    // Sem close() ao sair: no StrictMode o aviso "close" chegaria com a folha já reaberta (#215).
    return () => {
      if (quemAbriu instanceof HTMLElement) quemAbriu.focus()
    }
  }, [])

  const receita = vencimento.categoria.tipo === 'RECEITA'
  const repeticao = textoDaRepeticao(vencimento)
  const detalhes = [
    vencimento.categoria.nome,
    pago
      ? `vencimento ${formatarData(vencimento.vencimento).slice(0, 5)}`
      : quandoVence(vencimento, props.hoje),
    repeticao && repeticao.charAt(0).toLowerCase() + repeticao.slice(1),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    // onClose: Esc ou "Cancelar" fecharam o diálogo; a tela tira a folha.
    <dialog
      ref={folha}
      className={styles.folha}
      aria-labelledby="titulo-do-vencimento"
      onClose={aoFechar}
    >
      <div className={styles.conteudoDaFolha}>
        <div className={styles.cabecalhoDaFolha}>
          <IconeDaCategoria
            icone={vencimento.categoria.icone}
            cor={vencimento.categoria.cor}
            tamanho="grande"
          />
          <div>
            <h2 id="titulo-do-vencimento" className={styles.tituloDaFolha}>
              {pago
                ? vencimento.descricao
                : `${receita ? 'Receber' : 'Pagar'} ${vencimento.descricao}`}
            </h2>
            <p className={styles.subtituloDaFolha}>{detalhes}</p>
          </div>
        </div>

        {pago ? (
          <Pago {...props} fechar={() => folha.current?.close()} />
        ) : (
          <Pagar
            {...props}
            campoValor={campoValor}
            fechar={() => folha.current?.close()}
          />
        )}
      </div>
    </dialog>
  )
}

/** "vence hoje", "vence amanhã", "vence em 20/12" ou "venceu em 05/12". */
function quandoVence(vencimento: Vencimento, hoje: string): string {
  const dia = formatarData(vencimento.vencimento).slice(0, 5)
  if (vencimento.situacao === 'ATRASADA') return `venceu em ${dia}`
  if (vencimento.vencimento === hoje) return 'vence hoje'
  if (vencimento.vencimento === somarDias(hoje, 1)) return 'vence amanhã'
  return `vence em ${dia}`
}

type ErrosDoPagamento = Partial<Record<'valor' | 'data', string>>

function Pagar({
  vencimento,
  proximo,
  hoje,
  aoPagar,
  aoDesatualizar,
  campoValor,
  fechar,
}: Props & {
  campoValor: RefObject<HTMLInputElement | null>
  fechar: () => void
}) {
  const receita = vencimento.categoria.tipo === 'RECEITA'
  const [digitos, setDigitos] = useState(digitosDoValor(vencimento.valor))
  const [data, setData] = useState(hoje)
  const [erros, setErros] = useState<ErrosDoPagamento>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  // A mesma faixa de datas de um lançamento: de 1 ano atrás a 1 ano à frente.
  const minima = somarAnos(hoje, -1)
  const maxima = somarAnos(hoje, 1)

  async function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setErroGeral(null)
    const errosLocais: ErrosDoPagamento = {}
    if (!digitos || Number(digitos) === 0) {
      errosLocais.valor = 'O valor deve ser maior que zero.'
    }
    if (!data) {
      errosLocais.data = 'A data é obrigatória.'
    } else if (data < minima || data > maxima) {
      errosLocais.data = `A data deve estar entre ${formatarData(minima)} e ${formatarData(maxima)}.`
    }
    setErros(errosLocais)
    if (Object.keys(errosLocais).length > 0) return

    setEnviando(true)
    try {
      const criado = await pagarConta(vencimento.contaId, {
        vencimento: vencimento.vencimento,
        valor: valorParaApi(digitos),
        data,
      })
      aoPagar(criado)
    } catch (erro) {
      setEnviando(false)
      if (erro instanceof ErroDaApi && erro.erros.length > 0) {
        setErros({
          valor: erro.erroDoCampo('valor'),
          data: erro.erroDoCampo('data'),
        })
        const outro = erro.erroDoCampo('vencimento')
        if (outro) setErroGeral(outro)
        return
      }
      if (
        erro instanceof ErroDaApi &&
        (erro.status === 409 || erro.status === 404)
      ) {
        // Pago (ou a conta excluída) em outro aparelho: a lista estava desatualizada.
        setErroGeral(erro.detalhe)
        aoDesatualizar()
        return
      }
      setErroGeral(mensagemDoErro(erro))
    }
  }

  return (
    <form className={styles.conteudoDaFolha} onSubmit={confirmar} noValidate>
      <CampoValor
        ref={campoValor}
        rotulo={receita ? 'Valor recebido' : 'Valor pago'}
        dica={`Previsto: ${formatarMoeda(vencimento.valor)}. Mudou? Ajuste aqui.`}
        digitos={digitos}
        aoMudar={setDigitos}
        erro={erros.valor}
      />

      <div className={lancamento.grupo}>
        <label htmlFor="data-do-pagamento" className={lancamento.rotulo}>
          {receita ? 'Data do recebimento' : 'Data do pagamento'}
        </label>
        <input
          id="data-do-pagamento"
          type="date"
          className={lancamento.campo}
          value={data}
          min={minima}
          max={maxima}
          onChange={(evento) => setData(evento.target.value)}
          aria-invalid={erros.data ? true : undefined}
          aria-describedby={erros.data ? 'erro-data-do-pagamento' : undefined}
        />
        {erros.data && (
          <p id="erro-data-do-pagamento" className={lancamento.erroDoCampo}>
            {erros.data}
          </p>
        )}
      </div>

      <p className={styles.textoDaFolha}>
        Vira um lançamento de {receita ? 'receita' : 'despesa'} no Mês, em{' '}
        {vencimento.categoria.nome}.
        {proximo && ` O próximo vencimento fica para ${formatarData(proximo)}.`}
      </p>

      {erroGeral && (
        <p className={lancamento.erroGeral} role="alert">
          {erroGeral}
        </p>
      )}

      <div className={styles.botoesDaFolha}>
        <button
          type="submit"
          className={formulario.botaoPrincipal}
          disabled={enviando}
        >
          {enviando
            ? 'Confirmando…'
            : receita
              ? 'Confirmar recebimento'
              : 'Confirmar pagamento'}
        </button>
        <button
          type="button"
          className={formulario.botaoSecundario}
          onClick={fechar}
        >
          Cancelar
        </button>
        <Link
          to={`/contas/${vencimento.contaId}`}
          className={formulario.botaoSecundario}
        >
          Editar conta
        </Link>
      </div>
    </form>
  )
}

function Pago({
  vencimento,
  aoDesfazer,
  aoDesatualizar,
  fechar,
}: Props & { fechar: () => void }) {
  const receita = vencimento.categoria.tipo === 'RECEITA'
  const pagamento = vencimento.pagamento!
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function desfazer() {
    setErro(null)
    setEnviando(true)
    try {
      await desfazerPagamento(vencimento.contaId, vencimento.vencimento)
      aoDesfazer()
    } catch (falha) {
      setEnviando(false)
      setErro(mensagemDoErro(falha))
      if (falha instanceof ErroDaApi && falha.status === 404) aoDesatualizar()
    }
  }

  return (
    <>
      <dl className={styles.dadosDoPagamento}>
        <div>
          <dt>{receita ? 'Valor recebido' : 'Valor pago'}</dt>
          <dd>{formatarMoeda(pagamento.valor)}</dd>
        </div>
        <div>
          <dt>{receita ? 'Recebido em' : 'Pago em'}</dt>
          <dd>{formatarData(pagamento.data)}</dd>
        </div>
      </dl>
      <p className={styles.textoDaFolha}>
        O lançamento está no Mês. Desfazer o pagamento apaga esse lançamento, e
        a conta volta a ficar em aberto.
      </p>

      {erro && (
        <p className={lancamento.erroGeral} role="alert">
          {erro}
        </p>
      )}

      <div className={styles.botoesDaFolha}>
        <Link
          to={`/lancamentos/${pagamento.transacaoId}`}
          state={{ voltarPara: '/contas' }}
          className={formulario.botaoSecundario}
        >
          Ver lançamento
        </Link>
        <button
          type="button"
          className={formulario.botaoPerigo}
          onClick={() => void desfazer()}
          disabled={enviando}
        >
          {enviando ? 'Desfazendo…' : 'Desfazer pagamento'}
        </button>
        <button
          type="button"
          className={formulario.botaoSecundario}
          onClick={fechar}
        >
          Fechar
        </button>
      </div>
    </>
  )
}
