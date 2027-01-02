import { CalendarPlus, CloudOff, Lightbulb } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CarregarMais } from '../componentes/CarregarMais.tsx'
import { TelaVazia } from '../componentes/TelaVazia.tsx'
import { AvisoDePendentes } from '../fila/AvisoDePendentes.tsx'
import { useFila } from '../fila/useFila.ts'
import {
  formatarMes,
  mesAtual,
  mesValido,
  type Mes,
} from '../formatacao/datas.ts'
import { CartaoDoSaldo } from '../mes/CartaoDoSaldo.tsx'
import { CartoesNoMes } from '../mes/CartoesNoMes.tsx'
import { GastoPorDia } from '../mes/GastoPorDia.tsx'
import { LinksDoMes } from '../mes/LinksDoMes.tsx'
import { ListaDoMes } from '../mes/ListaDoMes.tsx'
import { ProximasContas } from '../mes/ProximasContas.tsx'
import { ResumoPorCategoria } from '../mes/ResumoPorCategoria.tsx'
import styles from '../mes/Mes.module.css'
import { SeletorDeMes } from '../mes/SeletorDeMes.tsx'
import { useComparacao } from '../mes/useComparacao.ts'
import { useGastoPorDia } from '../mes/useGastoPorDia.ts'
import { useResumoDoMes } from '../mes/useResumoDoMes.ts'
import { useSaldoDoMes } from '../mes/useSaldoDoMes.ts'
import { usePendentesNaLista } from '../mes/usePendentesNaLista.ts'
import { useTransacoesDoMes } from '../mes/useTransacoesDoMes.ts'
import { ContextoDosValores } from '../mes/valoresVisiveis.ts'
import { useSemInternet } from '../offline/estado.ts'
import { FaixaSemInternet } from '../offline/FaixaSemInternet.tsx'
import { mesesGuardadosEmTexto } from '../offline/textoDaFaixa.ts'
import { GuardadoNoMes } from '../metas/GuardadoNoMes.tsx'
import { LimitesNoMes } from '../planejar/LimitesNoMes.tsx'
import { useLimites } from '../planejar/useLimites.ts'
import { lerEsconderValores } from '../preferencias/esconderValores.ts'

/**
 * Tela do mês (#29): saldo em destaque com o olho que esconde os valores e a comparação com o mês
 * anterior (#188), as próximas contas (#308), resumo por categoria (#96) e transações agrupadas
 * por dia. As transações
 * chegam em páginas e a próxima é carregada ao rolar até o fim da lista (#92).
 * Saldo, resumo e transações carregam cada um no seu tempo, com o próprio erro e o próprio
 * "Tentar de novo" (#153): uma parte que falha não esconde as outras.
 *
 * O mês fica no endereço (/mes?m=2026-10). Assim o "voltar" do celular volta para o mês que
 * estava aberto antes, e recarregar a página não perde o mês. Sem `m` (ou com um valor
 * inválido), mostra o mês atual.
 *
 * Sem internet (#336, ADR-0041), tudo vem da cópia do aparelho, com a faixa "Sem internet · dados
 * de…" no topo; um mês fora da cópia mostra "Este mês não está no aparelho". Quando a conexão
 * volta, a tela busca tudo de novo na API.
 */
export function MesPagina() {
  const [parametros, setParametros] = useSearchParams()
  const m = parametros.get('m')
  const mes: Mes = mesValido(m) ? m : mesAtual()
  const { dados, tentarDeNovo, carregarMais } = useTransacoesDoMes(mes)
  const saldo = useSaldoDoMes(mes)
  const resumo = useResumoDoMes(mes)
  const comparacao = useComparacao(mes)
  const gastoPorDia = useGastoPorDia(mes)
  // Num mês que já acabou não há o que avisar: o aviso é para ainda dar tempo (#441).
  const { limites, recarregar: recarregarLimites } = useLimites(
    mes >= mesAtual() ? mes : null,
  )
  const recarregarSaldo = saldo.tentarDeNovo
  const recarregarResumo = resumo.tentarDeNovo
  const recarregarComparacao = comparacao.tentarDeNovo
  const recarregarGastoPorDia = gastoPorDia.tentarDeNovo
  // Quando algum lançamento guardado no aparelho chega ao servidor, ou quando uma conta é paga
  // pelo cartão das próximas contas, o mês é buscado de novo.
  const aoEnviarDaFila = useCallback(() => {
    tentarDeNovo()
    recarregarSaldo()
    recarregarResumo()
    recarregarComparacao()
    recarregarGastoPorDia()
    recarregarLimites()
  }, [
    tentarDeNovo,
    recarregarSaldo,
    recarregarResumo,
    recarregarComparacao,
    recarregarGastoPorDia,
    recarregarLimites,
  ])

  // O olho do saldo (#188): vale para todos os valores da tela, até trocar de tela. Começa fechado
  // se a pessoa ligou "Esconder valores ao abrir o Mês" (#195).
  const [visiveis, setVisiveis] = useState(() => !lerEsconderValores())
  const valores = useMemo(
    () => ({ visiveis, alternar: () => setVisiveis((v) => !v) }),
    [visiveis],
  )
  const fila = useFila(aoEnviarDaFila)
  const offline = useSemInternet()
  const temLancamentos =
    dados.situacao === 'pronto' && dados.transacoes.length > 0
  // Os aguardando envio entram na lista, fora do saldo (#337).
  const { naLista: pendentes, aguardando } = usePendentesNaLista(
    fila.todos,
    mes,
    dados.situacao === 'pronto' ? dados.transacoes : null,
  )
  const temNaLista = temLancamentos || pendentes.length > 0

  // A conexão voltou: busca tudo de novo na API, e a faixa "Sem internet" some.
  useEffect(() => {
    window.addEventListener('online', aoEnviarDaFila)
    return () => window.removeEventListener('online', aoEnviarDaFila)
  }, [aoEnviarDaFila])

  if (offline.semInternet && !offline.info.meses.includes(mes)) {
    const { meses } = offline.info
    const atual = mesAtual()
    return (
      <>
        <FaixaSemInternet />
        <SeletorDeMes
          mes={mes}
          aoMudar={(novo) => setParametros({ m: novo })}
        />
        <TelaVazia
          icone={CloudOff}
          titulo="Este mês não está no aparelho"
          texto={`Sem internet, dá para ver de ${mesesGuardadosEmTexto(meses)}. Conecte-se para ver este mês.`}
          acao={
            <button
              type="button"
              className={styles.botaoSecundario}
              onClick={() => setParametros({ m: atual })}
            >
              Ir para {formatarMes(atual).toLowerCase()}
            </button>
          }
        />
      </>
    )
  }

  return (
    <ContextoDosValores value={valores}>
      <FaixaSemInternet />
      <SeletorDeMes mes={mes} aoMudar={(novo) => setParametros({ m: novo })} />
      <AvisoDePendentes fila={fila} />
      <div className={styles.colunas}>
        {/* No computador, saldo e resumo ficam numa coluna à esquerda, parados, e a lista ao
            lado (#161). No celular as duas "colunas" somem e tudo fica um embaixo do outro. */}
        <div className={styles.colunaDoSaldo}>
          <LinksDoMes mes={mes} />
          <CartaoDoSaldo
            dados={saldo.dados}
            aoTentarDeNovo={saldo.tentarDeNovo}
            aguardando={aguardando}
          />
          {comparacao.texto && (
            <p className={styles.insight}>
              <Lightbulb size={20} aria-hidden="true" />
              <span>{comparacao.texto}</span>
            </p>
          )}
          <GuardadoNoMes mes={mes} />
          <LimitesNoMes mes={mes} limites={limites} />
          {/* Pagar uma conta por aqui cria um lançamento: o Mês é buscado de novo (#308). */}
          <ProximasContas mes={mes} aoMudar={aoEnviarDaFila} />
          {temLancamentos && (
            <GastoPorDia
              mes={mes}
              dados={gastoPorDia.dados}
              aoTentarDeNovo={gastoPorDia.tentarDeNovo}
            />
          )}
          {mes === mesAtual() && <CartoesNoMes />}
          {temLancamentos && (
            <ResumoPorCategoria
              dados={resumo.dados}
              aoTentarDeNovo={resumo.tentarDeNovo}
            />
          )}
        </div>

        <div className={styles.colunaDaLista}>
          {dados.situacao === 'carregando' && (
            <p className={styles.mensagem} role="status">
              Carregando lançamentos…
            </p>
          )}

          {dados.situacao === 'erro' && (
            <div className={styles.vazio} role="alert">
              <p className={styles.mensagem}>{dados.mensagem}</p>
              <button
                type="button"
                className={styles.botaoSecundario}
                onClick={tentarDeNovo}
              >
                Tentar de novo
              </button>
            </div>
          )}

          {/* Sem a lista do servidor, os que aguardam envio continuam à vista (#337). */}
          {dados.situacao === 'erro' && pendentes.length > 0 && (
            <ListaDoMes transacoes={[]} pendentes={pendentes} />
          )}

          {dados.situacao === 'pronto' && !temNaLista && (
            <TelaVazia
              icone={CalendarPlus}
              titulo={`Nenhum lançamento em ${formatarMes(mes).toLowerCase()}`}
              texto="Que tal registrar o primeiro, ou trazer o extrato do banco?"
              acao={
                <div className={styles.acoesDoVazio}>
                  <Link to="/" className={styles.botaoSecundario}>
                    Lançar agora
                  </Link>
                  {/* Atalho para quem chega sem nada lançado (#277). */}
                  <Link to="/conta/importar" className={styles.botaoSecundario}>
                    Importar extrato
                  </Link>
                </div>
              }
            />
          )}

          {dados.situacao === 'pronto' && temNaLista && (
            <>
              <ListaDoMes transacoes={dados.transacoes} pendentes={pendentes} />
              {dados.temMais && (
                <CarregarMais
                  aoCarregar={carregarMais}
                  carregando={dados.carregandoMais}
                  erro={dados.erroAoCarregarMais}
                />
              )}
            </>
          )}
        </div>
      </div>
    </ContextoDosValores>
  )
}
