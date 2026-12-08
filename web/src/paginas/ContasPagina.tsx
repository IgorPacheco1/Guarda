import { ChevronLeft, CircleCheck, Plus, ReceiptText } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { desfazerPagamento } from '../api/contas.ts'
import type { Vencimento } from '../api/tipos.ts'
import { Aviso, type DadosDoAviso } from '../componentes/Aviso.tsx'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { TelaVazia } from '../componentes/TelaVazia.tsx'
import { mensagemDoErro } from '../contas/conexao.ts'
import styles from '../contas/Contas.module.css'
import { FolhaDoVencimento } from '../contas/FolhaDoVencimento.tsx'
import { useVencimentos } from '../contas/useVencimentos.ts'
import {
  contasConcluidas,
  contasEmAberto,
  periodoDaTela,
  textoDaRepeticao,
  textoDoDia,
  totaisAte,
} from '../contas/vencimentos.ts'
import {
  hoje as calcularHoje,
  formatarData,
  periodoDoMes,
} from '../formatacao/datas.ts'
import editar from '../lancamento/Editar.module.css'
import lancamento from '../lancamento/Lancamento.module.css'
import mes from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'

type Filtro = 'emAberto' | 'concluidas'

/** Estado que quem abre a tela manda junto, para o "Voltar" levar de volta ao mesmo lugar. */
type EstadoRecebido = { voltarPara?: string } | null

/**
 * Contas a pagar e a receber (#305, ADR-0039), no modo Lista dos protótipos: quanto falta pagar e
 * receber até o fim do mês, e as contas em aberto agrupadas em Atrasadas, Esta semana e Mais
 * adiante (cada conta no seu próximo vencimento). "Concluídas" mostra o que foi pago desde o mês
 * passado. Tocar numa conta abre a folha de pagar ou receber, com "Editar conta" (#307).
 */
export function ContasPagina() {
  const voltarPara =
    (useLocation().state as EstadoRecebido)?.voltarPara ?? '/conta'
  const hoje = calcularHoje()
  const periodo = useMemo(() => periodoDaTela(hoje), [hoje])
  const { estado, tentarDeNovo, recarregar } = useVencimentos(periodo)
  const [filtro, setFiltro] = useState<Filtro>('emAberto')
  const [aberto, setAberto] = useState<Vencimento | null>(null)
  const [aviso, setAviso] = useState<DadosDoAviso | null>(null)
  const fecharAviso = useCallback(() => setAviso(null), [])

  /** "Desfazer" do aviso, logo depois de pagar: apaga o lançamento que acabou de ser criado. */
  async function desfazerLogoDepois(vencimento: Vencimento) {
    setAviso(null)
    try {
      await desfazerPagamento(vencimento.contaId, vencimento.vencimento)
      setAviso({ mensagem: 'Pagamento desfeito.' })
    } catch (erro) {
      setAviso({ mensagem: mensagemDoErro(erro) })
    }
    recarregar()
  }

  function pagou(vencimento: Vencimento) {
    setAberto(null)
    const receita = vencimento.categoria.tipo === 'RECEITA'
    setAviso({
      mensagem: `${receita ? 'Recebido' : 'Pago'}: ${vencimento.descricao}.`,
      acao: {
        rotulo: 'Desfazer',
        aoClicar: () => void desfazerLogoDepois(vencimento),
      },
    })
    recarregar()
  }

  function desfez() {
    setAberto(null)
    setAviso({ mensagem: 'Pagamento desfeito.' })
    recarregar()
  }

  return (
    <>
      <Link to={voltarPara} className={editar.voltar}>
        <ChevronLeft aria-hidden="true" size={20} />
        Voltar
      </Link>
      <div className={styles.topo}>
        <CabecalhoPagina titulo="Contas" />
        <Link to="/contas/nova" className={styles.novaConta}>
          <Plus aria-hidden="true" size={18} />
          Nova conta
        </Link>
      </div>

      {estado.situacao === 'carregando' && (
        <p className={mes.mensagem}>Carregando as contas…</p>
      )}

      {estado.situacao === 'erro' && (
        <div className={editar.estado}>
          <p role="alert">{estado.mensagem}</p>
          <button
            type="button"
            className={lancamento.botaoSecundario}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {estado.situacao === 'pronto' && (
        <ListaDasContas
          vencimentos={estado.vencimentos}
          hoje={hoje}
          filtro={filtro}
          aoFiltrar={setFiltro}
          aoAbrir={setAberto}
        />
      )}

      {aberto && estado.situacao === 'pronto' && (
        <FolhaDoVencimento
          vencimento={aberto}
          proximo={proximoEmAberto(estado.vencimentos, aberto)}
          hoje={hoje}
          aoPagar={() => pagou(aberto)}
          aoDesfazer={desfez}
          aoDesatualizar={recarregar}
          aoFechar={() => setAberto(null)}
        />
      )}
      {aviso && <Aviso {...aviso} aoFechar={fecharAviso} />}
    </>
  )
}

function ListaDasContas({
  vencimentos,
  hoje,
  filtro,
  aoFiltrar,
  aoAbrir,
}: {
  vencimentos: Vencimento[]
  hoje: string
  filtro: Filtro
  aoFiltrar: (filtro: Filtro) => void
  aoAbrir: (vencimento: Vencimento) => void
}) {
  const fimDoMes = periodoDoMes(hoje.slice(0, 7)).ate
  const { aPagar, aReceber } = totaisAte(vencimentos, fimDoMes)
  const emAberto = contasEmAberto(vencimentos, hoje)
  const quantasEmAberto =
    emAberto.atrasadas.length +
    emAberto.estaSemana.length +
    emAberto.maisAdiante.length
  const concluidas = contasConcluidas(vencimentos)
  const ate = formatarData(fimDoMes).slice(0, 5)

  return (
    <div className={styles.conteudo}>
      <dl className={styles.totais}>
        <div className={styles.total}>
          <dt className={styles.rotuloDoTotal}>A pagar até {ate}</dt>
          <dd className={styles.valorDoTotal}>
            <Valor valor={aPagar} />
          </dd>
        </div>
        <div className={styles.total}>
          <dt className={styles.rotuloDoTotal}>A receber até {ate}</dt>
          <dd className={`${styles.valorDoTotal} ${styles.receita}`}>
            <Valor valor={aReceber} />
          </dd>
        </div>
      </dl>

      <div className={lancamento.alternador} role="group" aria-label="Mostrar">
        <button
          type="button"
          className={lancamento.opcaoDoAlternador}
          aria-pressed={filtro === 'emAberto'}
          onClick={() => aoFiltrar('emAberto')}
        >
          Em aberto ({quantasEmAberto})
        </button>
        <button
          type="button"
          className={lancamento.opcaoDoAlternador}
          aria-pressed={filtro === 'concluidas'}
          onClick={() => aoFiltrar('concluidas')}
        >
          Concluídas
        </button>
      </div>

      {filtro === 'emAberto' &&
        (quantasEmAberto === 0 ? (
          <TelaVazia
            icone={ReceiptText}
            titulo={
              vencimentos.length === 0 ? 'Nenhuma conta ainda' : 'Tudo em dia'
            }
            texto={
              vencimentos.length === 0
                ? 'Cadastre o aluguel, a internet ou o salário e veja aqui o que vence.'
                : 'Nenhuma conta em aberto por enquanto.'
            }
            acao={
              <Link to="/contas/nova" className={mes.botaoSecundario}>
                Nova conta
              </Link>
            }
          />
        ) : (
          <div className={mes.dias}>
            <Grupo
              titulo="Atrasadas"
              classeDoTitulo={styles.atrasadas}
              vencimentos={emAberto.atrasadas}
              hoje={hoje}
              aoAbrir={aoAbrir}
            />
            <Grupo
              titulo="Esta semana"
              vencimentos={emAberto.estaSemana}
              hoje={hoje}
              aoAbrir={aoAbrir}
            />
            <Grupo
              titulo="Mais adiante"
              vencimentos={emAberto.maisAdiante}
              hoje={hoje}
              aoAbrir={aoAbrir}
            />
          </div>
        ))}

      {filtro === 'concluidas' &&
        (concluidas.length === 0 ? (
          <TelaVazia
            icone={CircleCheck}
            titulo="Nada pago por aqui ainda"
            texto="As contas pagas ou recebidas desde o mês passado aparecem aqui."
            acao={
              <button
                type="button"
                className={mes.botaoSecundario}
                onClick={() => aoFiltrar('emAberto')}
              >
                Ver as em aberto
              </button>
            }
          />
        ) : (
          <div className={mes.dias}>
            <Grupo
              titulo="Pagas e recebidas"
              vencimentos={concluidas}
              hoje={hoje}
              aoAbrir={aoAbrir}
              concluidas
            />
          </div>
        ))}
    </div>
  )
}

function Grupo({
  titulo,
  classeDoTitulo,
  vencimentos,
  hoje,
  aoAbrir,
  concluidas = false,
}: {
  titulo: string
  classeDoTitulo?: string
  vencimentos: Vencimento[]
  hoje: string
  aoAbrir: (vencimento: Vencimento) => void
  concluidas?: boolean
}) {
  if (vencimentos.length === 0) return null
  return (
    <section className={mes.dia}>
      <h2
        className={
          classeDoTitulo
            ? `${mes.tituloDoDia} ${classeDoTitulo}`
            : mes.tituloDoDia
        }
      >
        {titulo}
      </h2>
      <ul className={mes.lista}>
        {vencimentos.map((vencimento) => (
          <li key={`${vencimento.contaId}-${vencimento.vencimento}`}>
            <LinhaDoVencimento
              vencimento={vencimento}
              hoje={hoje}
              concluida={concluidas}
              aoAbrir={() => aoAbrir(vencimento)}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * Uma conta na lista: ícone da categoria, descrição, quando vence e a repetição, e o valor. Tocar
 * abre a folha de pagar ou receber (ou, se já foi pago, a do pagamento) (#307).
 */
function LinhaDoVencimento({
  vencimento,
  hoje,
  concluida,
  aoAbrir,
}: {
  vencimento: Vencimento
  hoje: string
  concluida: boolean
  aoAbrir: () => void
}) {
  const { categoria, pagamento } = vencimento
  const repeticao = textoDaRepeticao(vencimento)
  const receita = categoria.tipo === 'RECEITA'
  const quando =
    concluida && pagamento
      ? `${receita ? 'Recebida' : 'Paga'} em ${textoDoDia(pagamento.data, hoje)}`
      : textoDoDia(vencimento.vencimento, hoje)
  const venceHoje = !concluida && vencimento.vencimento === hoje

  return (
    <button
      type="button"
      className={`${mes.item} ${styles.botaoDoItem}`}
      onClick={aoAbrir}
    >
      <div className={mes.inicioDoItem}>
        <IconeDaCategoria icone={categoria.icone} cor={categoria.cor} />
        <div className={mes.textos}>
          <span className={mes.categoria}>{vencimento.descricao}</span>
          <span className={`${mes.descricao} ${styles.subtitulo}`}>
            <span className={venceHoje ? styles.venceHoje : undefined}>
              {quando}
            </span>
            {repeticao && ` · ${repeticao}`}
          </span>
        </div>
      </div>
      <span className={receita ? `${mes.valor} ${mes.receita}` : mes.valor}>
        <Valor
          valor={concluida && pagamento ? pagamento.valor : vencimento.valor}
          tipo={categoria.tipo}
        />
      </span>
    </button>
  )
}

/** O próximo vencimento em aberto da mesma conta, depois deste (para a folha dizer quando fica). */
function proximoEmAberto(
  vencimentos: Vencimento[],
  atual: Vencimento,
): string | null {
  return (
    vencimentos
      .filter(
        (v) =>
          v.contaId === atual.contaId &&
          v.vencimento > atual.vencimento &&
          v.situacao !== 'PAGA',
      )
      .map((v) => v.vencimento)
      .sort()[0] ?? null
  )
}
