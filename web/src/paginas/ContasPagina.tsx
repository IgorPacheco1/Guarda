import {
  CalendarPlus,
  ChevronLeft,
  CircleCheck,
  Plus,
  ReceiptText,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import type { Vencimento } from '../api/tipos.ts'
import { Aviso } from '../componentes/Aviso.tsx'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { TelaVazia } from '../componentes/TelaVazia.tsx'
import { CalendarioDasContas } from '../contas/CalendarioDasContas.tsx'
import styles from '../contas/Contas.module.css'
import { FolhaDoVencimento } from '../contas/FolhaDoVencimento.tsx'
import { useAvisoDoPagamento } from '../contas/useAvisoDoPagamento.ts'
import { useVencimentos } from '../contas/useVencimentos.ts'
import {
  contasConcluidas,
  contasEmAberto,
  periodoDaTela,
  proximoEmAberto,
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
import {
  lerVisaoDasContas,
  salvarVisaoDasContas,
  type VisaoDasContas,
} from '../preferencias/visaoDasContas.ts'

type Filtro = 'emAberto' | 'concluidas'

/** A folha aberta: o vencimento e o próximo da mesma conta (para a folha dizer quando fica). */
type Aberto = { vencimento: Vencimento; proximo: string | null }

/** Estado que quem abre a tela manda junto, para o "Voltar" levar de volta ao mesmo lugar. */
type EstadoRecebido = { voltarPara?: string } | null

/**
 * Contas a pagar e a receber (#305, ADR-0039), no modo Lista dos protótipos: quanto falta pagar e
 * receber até o fim do mês, e as contas em aberto agrupadas em Atrasadas, Esta semana e Mais
 * adiante (cada conta no seu próximo vencimento). "Concluídas" mostra o que foi pago desde o mês
 * passado. Tocar numa conta abre a folha de pagar ou receber, com "Editar conta" (#307).
 *
 * "Ver como" troca entre a Lista e o Calendário (#309); o app lembra a última escolha.
 */
export function ContasPagina() {
  const voltarPara =
    (useLocation().state as EstadoRecebido)?.voltarPara ?? '/conta'
  const hoje = calcularHoje()
  const periodo = useMemo(() => periodoDaTela(hoje), [hoje])
  const { estado, tentarDeNovo, recarregar } = useVencimentos(periodo)
  const [filtro, setFiltro] = useState<Filtro>('emAberto')
  const [visao, setVisao] = useState<VisaoDasContas>(lerVisaoDasContas)
  const [aberto, setAberto] = useState<Aberto | null>(null)
  // Muda a cada pagamento ou desfazer: o calendário busca o mês dele de novo (#309).
  const [versao, setVersao] = useState(0)
  const atualizar = useCallback(() => {
    recarregar()
    setVersao((n) => n + 1)
  }, [recarregar])
  const { aviso, fecharAviso, pagou, desfez } = useAvisoDoPagamento(atualizar)

  function escolherVisao(nova: VisaoDasContas) {
    setVisao(nova)
    salvarVisaoDasContas(nova)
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

      <div className={styles.conteudo}>
        <div
          className={lancamento.alternador}
          role="group"
          aria-label="Ver como"
        >
          <button
            type="button"
            className={lancamento.opcaoDoAlternador}
            aria-pressed={visao === 'lista'}
            onClick={() => escolherVisao('lista')}
          >
            Lista
          </button>
          <button
            type="button"
            className={lancamento.opcaoDoAlternador}
            aria-pressed={visao === 'calendario'}
            onClick={() => escolherVisao('calendario')}
          >
            Calendário
          </button>
        </div>

        {visao === 'calendario' && (
          <CalendarioDasContas
            hoje={hoje}
            versao={versao}
            aoAbrir={(vencimento, proximo) =>
              setAberto({ vencimento, proximo })
            }
          />
        )}

        {visao === 'lista' && estado.situacao === 'carregando' && (
          <p className={mes.mensagem}>Carregando as contas…</p>
        )}

        {visao === 'lista' && estado.situacao === 'erro' && (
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

        {visao === 'lista' && estado.situacao === 'pronto' && (
          <ListaDasContas
            vencimentos={estado.vencimentos}
            hoje={hoje}
            filtro={filtro}
            aoFiltrar={setFiltro}
            aoAbrir={(vencimento) =>
              setAberto({
                vencimento,
                proximo: proximoEmAberto(estado.vencimentos, vencimento),
              })
            }
          />
        )}
      </div>

      {/* Levar as contas ao calendário do aparelho (#310). */}
      <div className={styles.levarAoCalendario}>
        <Link to="/contas/calendario" className={mes.botaoSecundario}>
          <CalendarPlus aria-hidden="true" size={18} />
          Adicionar ao calendário
        </Link>
        <p className={styles.textoDaFolha}>
          O calendário do celular avisa 1 dia antes de cada vencimento.
        </p>
      </div>

      {aberto && (
        <FolhaDoVencimento
          vencimento={aberto.vencimento}
          proximo={aberto.proximo}
          hoje={hoje}
          aoPagar={() => {
            setAberto(null)
            pagou(aberto.vencimento)
          }}
          aoDesfazer={() => {
            setAberto(null)
            desfez()
          }}
          aoDesatualizar={atualizar}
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
