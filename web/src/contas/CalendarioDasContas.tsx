import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Vencimento } from '../api/tipos.ts'
import {
  formatarMes,
  mesVizinho,
  periodoDoMes,
  type Mes,
} from '../formatacao/datas.ts'
import mes from '../mes/Mes.module.css'
import {
  casasDoMes,
  diaPelaTecla,
  marcasDoDia,
  rotuloDoDia,
  tituloDoDia,
  vencimentosPorDia,
  type MarcasDoDia,
} from './calendario.ts'
import styles from './Contas.module.css'
import { LinhaComPagar } from './LinhaComPagar.tsx'
import { useVencimentos } from './useVencimentos.ts'
import { proximoEmAberto } from './vencimentos.ts'

const DIAS_DA_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

type Props = {
  hoje: string
  /** Muda quando uma conta é paga ou desfeita: o mês é buscado de novo. */
  versao: number
  aoAbrir: (vencimento: Vencimento, proximo: string | null) => void
}

/**
 * O calendário das Contas (#309): a grade do mês, começando no domingo, com as marcas de cada dia
 * (a pagar: ponto; a receber: anel; atrasada: "!"; paga ou recebida: ✓) e a legenda. Tocar num dia
 * mostra as contas dele, com pagar ou receber.
 *
 * As marcas não dependem só da cor (cada uma tem um desenho), e cada dia diz ao leitor de tela
 * quantas contas tem. Pelo teclado, a grade é uma parada só do Tab, e as setas andam pelos dias.
 */
export function CalendarioDasContas({ hoje, versao, aoAbrir }: Props) {
  const [mesDoCalendario, setMes] = useState<Mes>(hoje.slice(0, 7))
  const [escolhido, setEscolhido] = useState(hoje)
  const periodo = useMemo(
    () => periodoDoMes(mesDoCalendario),
    [mesDoCalendario],
  )
  // Sem internet, o calendário vem da cópia do aparelho, sem pagar (#339).
  const { estado, tentarDeNovo, recarregar } = useVencimentos(periodo, {
    usarCopia: true,
    comFaturas: true,
  })
  const dias = useRef(new Map<string, HTMLButtonElement>())
  const focarOEscolhido = useRef(false)

  // Pagou ou desfez (na folha, que é da tela): busca o mês de novo. A primeira vez não conta.
  const versaoVista = useRef(versao)
  useEffect(() => {
    if (versaoVista.current === versao) return
    versaoVista.current = versao
    recarregar()
  }, [versao, recarregar])

  // Andou pelo teclado: o foco vai junto para o dia novo.
  useEffect(() => {
    if (!focarOEscolhido.current) return
    focarOEscolhido.current = false
    dias.current.get(escolhido)?.focus()
  }, [escolhido])

  const casas = casasDoMes(mesDoCalendario)
  const porDia =
    estado.situacao === 'pronto'
      ? vencimentosPorDia(estado.vencimentos, mesDoCalendario)
      : new Map<string, Vencimento[]>()
  // O dia escolhido é sempre deste mês: ao trocar de mês, vale hoje (no mês atual) ou o dia 1.
  const diaEscolhido = casas.includes(escolhido)
    ? escolhido
    : `${mesDoCalendario}-01`

  function trocarDeMes(deslocamento: number) {
    const novo = mesVizinho(mesDoCalendario, deslocamento)
    setMes(novo)
    setEscolhido(novo === hoje.slice(0, 7) ? hoje : `${novo}-01`)
  }

  function andarPeloTeclado(evento: KeyboardEvent<HTMLButtonElement>) {
    const destino = diaPelaTecla(diaEscolhido, evento.key, casas)
    if (
      evento.key.startsWith('Arrow') ||
      ['Home', 'End'].includes(evento.key)
    ) {
      evento.preventDefault()
    }
    if (!destino) return
    focarOEscolhido.current = true
    setEscolhido(destino)
  }

  const contasDoDia = porDia.get(diaEscolhido) ?? []
  const nomeDoMes = formatarMes(mesDoCalendario)

  return (
    <>
      <section
        className={styles.calendario}
        aria-labelledby="titulo-do-calendario"
      >
        <div className={styles.topoDoCalendario}>
          <button
            type="button"
            className={styles.setaDoCalendario}
            aria-label="Mês anterior"
            onClick={() => trocarDeMes(-1)}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <h2 id="titulo-do-calendario" className={styles.mesDoCalendario}>
            {nomeDoMes}
          </h2>
          <button
            type="button"
            className={styles.setaDoCalendario}
            aria-label="Próximo mês"
            onClick={() => trocarDeMes(1)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.semana} aria-hidden="true">
          {DIAS_DA_SEMANA.map((dia, indice) => (
            <span key={indice}>{dia}</span>
          ))}
        </div>
        <div
          className={styles.grade}
          role="group"
          aria-label={`Dias de ${nomeDoMes.toLowerCase()}`}
        >
          {casas.map((data, indice) =>
            data === null ? (
              <span key={`vazio-${indice}`} aria-hidden="true" />
            ) : (
              <Dia
                key={data}
                data={data}
                marcas={marcasDoDia(porDia.get(data))}
                hoje={data === hoje}
                escolhido={data === diaEscolhido}
                aoEscolher={() => setEscolhido(data)}
                aoTeclar={andarPeloTeclado}
                registrar={(botao) => {
                  if (botao) dias.current.set(data, botao)
                  else dias.current.delete(data)
                }}
              />
            ),
          )}
        </div>

        <ul className={styles.legenda}>
          <li>
            <span className={styles.marcaAPagar} aria-hidden="true" />A pagar
          </li>
          <li>
            <span className={styles.marcaAReceber} aria-hidden="true" />A
            receber
          </li>
          <li>
            <span className={styles.marcaAtrasada} aria-hidden="true">
              !
            </span>
            Atrasada
          </li>
          <li>
            <Check className={styles.marcaPaga} size={12} aria-hidden="true" />
            Paga ou recebida
          </li>
        </ul>

        {estado.situacao === 'carregando' && (
          <p className={mes.mensagem} role="status">
            Carregando as contas do mês…
          </p>
        )}
        {estado.situacao === 'erro' && (
          <div className={styles.erroDasContas} role="alert">
            <p className={mes.mensagem}>{estado.mensagem}</p>
            <button
              type="button"
              className={mes.botaoSecundario}
              onClick={tentarDeNovo}
            >
              Tentar de novo
            </button>
          </div>
        )}
      </section>

      {estado.situacao === 'pronto' && (
        <section className={mes.resumo} aria-labelledby="titulo-do-dia">
          <h2 id="titulo-do-dia" className={mes.tituloDoResumo}>
            {tituloDoDia(diaEscolhido, hoje)}
          </h2>
          {contasDoDia.length === 0 ? (
            <p className={mes.mensagem}>Nenhuma conta neste dia.</p>
          ) : (
            <ul className={styles.listaDoCartao}>
              {contasDoDia.map((vencimento) => (
                <li key={vencimento.contaId}>
                  <LinhaComPagar
                    vencimento={vencimento}
                    hoje={hoje}
                    destaque={vencimento.situacao === 'ATRASADA'}
                    aoPagar={
                      estado.daCopia
                        ? undefined
                        : () =>
                            aoAbrir(
                              vencimento,
                              proximoEmAberto(estado.vencimentos, vencimento),
                            )
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}

function Dia({
  data,
  marcas,
  hoje,
  escolhido,
  aoEscolher,
  aoTeclar,
  registrar,
}: {
  data: string
  marcas: MarcasDoDia
  hoje: boolean
  escolhido: boolean
  aoEscolher: () => void
  aoTeclar: (evento: KeyboardEvent<HTMLButtonElement>) => void
  registrar: (botao: HTMLButtonElement | null) => void
}) {
  const classes = [
    styles.dia,
    hoje && styles.diaDeHoje,
    escolhido && styles.diaEscolhido,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button
      ref={registrar}
      type="button"
      className={classes}
      aria-label={rotuloDoDia(data, marcas)}
      aria-pressed={escolhido}
      aria-current={hoje ? 'date' : undefined}
      // Uma parada só do Tab na grade: o dia escolhido. As setas andam pelos outros.
      tabIndex={escolhido ? 0 : -1}
      onClick={aoEscolher}
      onKeyDown={aoTeclar}
    >
      {Number(data.slice(8))}
      <span className={styles.marcasDoDia} aria-hidden="true">
        {marcas.atrasadas > 0 && (
          <span className={styles.marcaAtrasada}>!</span>
        )}
        {marcas.aPagar > 0 && <span className={styles.marcaAPagar} />}
        {marcas.aReceber > 0 && <span className={styles.marcaAReceber} />}
        {marcas.pagas + marcas.recebidas > 0 && (
          <Check className={styles.marcaPaga} size={12} />
        )}
      </span>
    </button>
  )
}
