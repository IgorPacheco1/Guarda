import { CalendarPlus, ChevronLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ErroDaApi } from '../api/cliente.ts'
import { baixarCalendario, type OpcoesDoCalendario } from '../api/contas.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import formulario from '../componentes/Formulario.module.css'
import { MENSAGEM_SEM_CONEXAO } from '../contas/conexao.ts'
import styles from '../contas/Contas.module.css'
import {
  buscarLembretesDosCartoes,
  type LembreteDoCartao,
} from '../contas/faturasNasContas.ts'
import {
  aparelhoAtual,
  escolherCaminho,
  levarAoCalendario,
  type Caminho,
  type Resultado,
} from '../contas/levarAoCalendario.ts'
import { eventosDoCalendario } from '../contas/previaDoCalendario.ts'
import { useVencimentos } from '../contas/useVencimentos.ts'
import { periodoDaTela } from '../contas/vencimentos.ts'
import { hoje as calcularHoje } from '../formatacao/datas.ts'
import editar from '../lancamento/Editar.module.css'
import lancamento from '../lancamento/Lancamento.module.css'
import mes from '../mes/Mes.module.css'
import {
  lerOpcoesDoCalendario,
  salvarOpcoesDoCalendario,
  TAMANHO_MAXIMO_DO_NOME_DO_CALENDARIO,
} from '../preferencias/opcoesDoCalendario.ts'

const NOME_DO_ARQUIVO = 'guarda-contas.ics'

/** Quantas contas a prévia mostra; o resto vira "e mais N contas". */
const NA_PREVIA = 2

export const MENSAGEM_SEM_CONEXAO_DO_CALENDARIO =
  'Sem conexão. Para levar as contas ao calendário é preciso estar com internet.'

/** O que o botão vai fazer neste aparelho, dito antes do toque. */
const EXPLICACAO: Record<Caminho, string> = {
  compartilhar:
    'Num toque, as contas vão para o app de calendário: o celular pergunta só em qual agenda guardar.',
  abrir:
    'Num toque, o calendário abre com as contas: é só tocar em "Adicionar todos".',
  baixar:
    'O arquivo das contas é baixado: abra ele e o seu calendário adiciona todas de uma vez.',
}

/** Depois do toque: o que aconteceu e o próximo passo, se houver. */
const DEPOIS: Record<Exclude<Resultado, 'cancelado'>, string> = {
  compartilhado: 'Pronto: as contas foram para o calendário.',
  aberto: 'O calendário abriu com as contas: toque em "Adicionar todos".',
  baixado: `Pronto: ${NOME_DO_ARQUIVO} foi baixado. Abra o arquivo para adicionar as contas ao seu calendário (no Google Agenda, em Configurações › Importar).`,
}

/**
 * "Adicionar ao calendário" (#310, ADR-0040): as opções do arquivo (quais contas, valor no
 * título, categoria e parcela, nome do calendário), a prévia de como fica e um botão só, que leva
 * todas as contas escolhidas para o calendário do aparelho pelo melhor caminho dele (ver
 * `levarAoCalendario.ts`). As opções ficam guardadas no aparelho para a próxima vez.
 */
export function AdicionarAoCalendarioPagina() {
  const hoje = calcularHoje()
  const periodo = useMemo(() => periodoDaTela(hoje), [hoje])
  const { estado } = useVencimentos(periodo)
  // As faturas dos cartões (#409); `null` enquanto não chegam. Se falhar, a prévia fica só com as contas:
  // o arquivo vem pronto do servidor de qualquer jeito.
  const [cartoes, setCartoes] = useState<LembreteDoCartao[] | null>(null)
  useEffect(() => {
    let ativo = true
    buscarLembretesDosCartoes(periodo, hoje)
      .catch(() => [])
      .then((lembretes) => {
        if (ativo) setCartoes(lembretes)
      })
    return () => {
      ativo = false
    }
  }, [periodo, hoje])
  const [opcoes, setOpcoes] = useState<OpcoesDoCalendario>(
    lerOpcoesDoCalendario,
  )
  const [enviando, setEnviando] = useState(false)
  const [mensagem, setMensagem] = useState<{
    tipo: 'ok' | 'erro'
    texto: string
  } | null>(null)
  // O caminho depende só do aparelho; o arquivo vazio serve para perguntar se ele compartilha.
  const caminho = useMemo(
    () =>
      escolherCaminho(
        aparelhoAtual(
          new File([''], NOME_DO_ARQUIVO, { type: 'text/calendar' }),
        ),
      ),
    [],
  )

  function mudar(mudanca: Partial<OpcoesDoCalendario>) {
    const novas = { ...opcoes, ...mudanca }
    setOpcoes(novas)
    salvarOpcoesDoCalendario(novas)
    setMensagem(null)
  }

  const nenhumTipo = !opcoes.aPagar && !opcoes.aReceber
  const eventos =
    estado.situacao === 'pronto'
      ? eventosDoCalendario(estado.vencimentos, opcoes, hoje, cartoes ?? [])
      : []
  const semContas =
    estado.situacao === 'pronto' && cartoes !== null && eventos.length === 0
  const semConexao =
    estado.situacao === 'erro' && estado.mensagem === MENSAGEM_SEM_CONEXAO

  async function adicionar() {
    setMensagem(null)
    setEnviando(true)
    try {
      const baixado = await baixarCalendario(opcoes)
      const arquivo = new File([baixado.conteudo], NOME_DO_ARQUIVO, {
        type: 'text/calendar',
      })
      const resultado = await levarAoCalendario(arquivo, caminho)
      if (resultado !== 'cancelado') {
        setMensagem({ tipo: 'ok', texto: DEPOIS[resultado] })
      }
    } catch (erro) {
      setMensagem({
        tipo: 'erro',
        texto:
          erro instanceof ErroDaApi && erro.status !== 0
            ? erro.detalhe
            : MENSAGEM_SEM_CONEXAO_DO_CALENDARIO,
      })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <Link to="/contas" className={editar.voltar}>
        <ChevronLeft aria-hidden="true" size={20} />
        Voltar para as Contas
      </Link>
      <CabecalhoPagina titulo="Adicionar ao calendário" />

      <div className={styles.conteudo}>
        <fieldset
          className={lancamento.grupo}
          aria-describedby={nenhumTipo ? 'erro-dos-tipos' : undefined}
        >
          <legend className={lancamento.rotulo}>Quais contas entram</legend>
          <div className={styles.opcoesDaRepeticao}>
            <label className={styles.opcaoDaRepeticao}>
              <input
                type="checkbox"
                checked={opcoes.aPagar}
                onChange={(evento) => mudar({ aPagar: evento.target.checked })}
              />
              A pagar
            </label>
            <label className={styles.opcaoDaRepeticao}>
              <input
                type="checkbox"
                checked={opcoes.aReceber}
                onChange={(evento) =>
                  mudar({ aReceber: evento.target.checked })
                }
              />
              A receber
            </label>
          </div>
          {nenhumTipo && (
            <p id="erro-dos-tipos" className={lancamento.erroDoCampo}>
              Escolha pelo menos um tipo de conta.
            </p>
          )}
        </fieldset>

        <div className={styles.opcoesDoCalendario}>
          <label className={styles.opcaoDoCalendario}>
            Mostrar o valor no título
            <input
              type="checkbox"
              checked={opcoes.valorNoTitulo}
              onChange={(evento) =>
                mudar({ valorNoTitulo: evento.target.checked })
              }
            />
          </label>
          <label className={styles.opcaoDoCalendario}>
            Mostrar a categoria e a parcela
            <input
              type="checkbox"
              checked={opcoes.detalhes}
              onChange={(evento) => mudar({ detalhes: evento.target.checked })}
            />
          </label>
          <div className={styles.opcaoDoCalendario}>
            <label htmlFor="nome-do-calendario">Nome do calendário</label>
            <input
              id="nome-do-calendario"
              className={`${lancamento.campo} ${styles.nomeDoCalendario}`}
              maxLength={TAMANHO_MAXIMO_DO_NOME_DO_CALENDARIO}
              autoComplete="off"
              value={opcoes.nome}
              onChange={(evento) => mudar({ nome: evento.target.value })}
            />
          </div>
        </div>
        {!opcoes.valorNoTitulo && (
          <p className={styles.textoDaFolha}>
            Sem o valor no título, quem vê a tela bloqueada do seu celular não
            vê quanto é cada conta.
          </p>
        )}

        <section
          className={lancamento.grupo}
          aria-labelledby="titulo-da-previa"
        >
          <h2 id="titulo-da-previa" className={lancamento.rotulo}>
            Como aparece no calendário
          </h2>
          {estado.situacao === 'carregando' && (
            <p className={mes.mensagem}>Carregando a prévia…</p>
          )}
          {estado.situacao === 'erro' && (
            <p className={mes.mensagem} role="alert">
              {semConexao
                ? MENSAGEM_SEM_CONEXAO_DO_CALENDARIO
                : estado.mensagem}
            </p>
          )}
          {semContas && !nenhumTipo && (
            <p className={mes.mensagem}>
              Nenhuma conta em aberto para o calendário.{' '}
              <Link to="/contas/nova">Cadastrar uma conta</Link>
            </p>
          )}
          {eventos.slice(0, NA_PREVIA).map((evento) => (
            <div
              key={evento.contaId}
              className={
                evento.receita
                  ? `${styles.eventoDaPrevia} ${styles.eventoDeReceita}`
                  : styles.eventoDaPrevia
              }
            >
              <span className={styles.tituloDoEvento}>{evento.titulo}</span>
              <span className={styles.subtituloDaFolha}>{evento.quando}</span>
              <span className={styles.subtituloDaFolha}>{evento.detalhes}</span>
            </div>
          ))}
          {eventos.length > NA_PREVIA && (
            <p className={mes.mensagem}>
              e mais {eventos.length - NA_PREVIA}{' '}
              {eventos.length - NA_PREVIA === 1 ? 'conta' : 'contas'}
            </p>
          )}
        </section>

        <button
          type="button"
          className={`${formulario.botaoPrincipal} ${styles.botaoDoCalendario}`}
          disabled={enviando || nenhumTipo || semContas}
          onClick={() => void adicionar()}
        >
          <CalendarPlus size={20} aria-hidden="true" />
          {enviando ? 'Preparando…' : 'Adicionar ao calendário'}
        </button>
        <p className={styles.textoDaFolha}>{EXPLICACAO[caminho]}</p>
        <p
          className={
            mensagem?.tipo === 'erro'
              ? lancamento.erroGeral
              : styles.textoDaFolha
          }
          role={mensagem?.tipo === 'erro' ? 'alert' : 'status'}
        >
          {mensagem?.texto}
        </p>
      </div>
    </>
  )
}
