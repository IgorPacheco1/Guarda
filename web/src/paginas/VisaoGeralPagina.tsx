import { CalendarPlus, ChevronLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { TelaVazia } from '../componentes/TelaVazia.tsx'
import estilosDaConta from '../conta/Conta.module.css'
import { mesAtual } from '../formatacao/datas.ts'
import estilosDoMes from '../mes/Mes.module.css'
import { ContextoDosValores } from '../mes/valoresVisiveis.ts'
import {
  buscarResumoMensalOuCopia,
  buscarResumoOuCopia,
} from '../offline/comCopia.ts'
import { useSemInternet } from '../offline/estado.ts'
import { FaixaSemInternet } from '../offline/FaixaSemInternet.tsx'
import { mesesGuardadosEmTexto } from '../offline/textoDaFaixa.ts'
import { lerEsconderValores } from '../preferencias/esconderValores.ts'
import { CategoriasDoPeriodo } from '../visaoGeral/CategoriasDoPeriodo.tsx'
import { MesAMes } from '../visaoGeral/MesAMes.tsx'
import {
  opcaoValida,
  periodoDaOpcao,
  type OpcaoDePeriodo,
} from '../visaoGeral/periodos.ts'
import { TotaisDoPeriodo } from '../visaoGeral/TotaisDoPeriodo.tsx'
import { useConsulta } from '../visaoGeral/useConsulta.ts'
import styles from '../visaoGeral/VisaoGeral.module.css'

/**
 * Visão geral (#399): vários meses somados de uma vez. Quanto sobrou, recebeu e gastou, o gráfico
 * mês a mês e para onde foi o dinheiro, em 6 meses, no ano ou em tudo. Abre por um botão no Mês.
 *
 * O período fica no endereço (/visao-geral?p=ano), como o mês na tela do Mês.
 *
 * As categorias são pedidas depois dos totais, com o mesmo período que eles somaram: em "Tudo" quem
 * sabe onde começa é a API, e sem internet a soma pode cobrir só parte do período. Assim as duas
 * partes da tela sempre falam dos mesmos dias.
 */
export function VisaoGeralPagina() {
  const [parametros, setParametros] = useSearchParams()
  const p = parametros.get('p')
  const opcao: OpcaoDePeriodo = opcaoValida(p) ? p : 'seis'
  const mes = mesAtual()

  const consultaDosTotais = useMemo(
    () => () => buscarResumoMensalOuCopia(periodoDaOpcao(opcao, mes)),
    [opcao, mes],
  )
  const totais = useConsulta(
    consultaDosTotais,
    'Não foi possível carregar a visão geral.',
  )
  const resumo =
    totais.dados.situacao === 'pronto' ? totais.dados.resposta : null
  const temLancamentos =
    resumo !== null && (resumo.receitas > 0 || resumo.despesas > 0)
  const consultaDasCategorias = useMemo(
    () =>
      resumo && temLancamentos
        ? () => buscarResumoOuCopia({ de: resumo.de, ate: resumo.ate })
        : null,
    [resumo, temLancamentos],
  )
  const categorias = useConsulta(
    consultaDasCategorias,
    'Não foi possível carregar as categorias.',
  )

  // O olho, como no Mês (#188). Quem fechou lá e tocou em "Visão geral" chega com ele fechado.
  const { state } = useLocation()
  const [visiveis, setVisiveis] = useState(
    () =>
      !(state as { esconderValores?: boolean } | null)?.esconderValores &&
      !lerEsconderValores(),
  )
  const valores = useMemo(
    () => ({ visiveis, alternar: () => setVisiveis((v) => !v) }),
    [visiveis],
  )

  // A conexão voltou: busca tudo de novo na API, e a faixa "Sem internet" some.
  const offline = useSemInternet()
  const { tentarDeNovo } = totais
  useEffect(() => {
    window.addEventListener('online', tentarDeNovo)
    return () => window.removeEventListener('online', tentarDeNovo)
  }, [tentarDeNovo])

  const opcoes: [OpcaoDePeriodo, string][] = [
    ['seis', '6 meses'],
    ['ano', mes.slice(0, 4)],
    ['tudo', 'Tudo'],
  ]

  return (
    <ContextoDosValores value={valores}>
      <FaixaSemInternet />
      <Link to="/mes" className={estilosDaConta.voltar}>
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar para o Mês
      </Link>
      <CabecalhoPagina titulo="Visão geral" />

      <div className={styles.periodos} role="group" aria-label="Período">
        {opcoes.map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            className={styles.periodo}
            aria-pressed={opcao === valor}
            // replace: trocar de período não enche o histórico; "voltar" sai da tela.
            onClick={() => setParametros({ p: valor }, { replace: true })}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {offline.semInternet && (
        <p className={styles.aviso}>
          Sem internet, a soma olha só os lançamentos guardados neste aparelho:{' '}
          {mesesGuardadosEmTexto(offline.info.meses)}.
        </p>
      )}

      {totais.dados.situacao === 'carregando' && (
        <p className={estilosDoMes.mensagem} role="status">
          Somando os meses…
        </p>
      )}

      {totais.dados.situacao === 'erro' && (
        <div className={estilosDoMes.vazio} role="alert">
          <p className={estilosDoMes.mensagem}>{totais.dados.mensagem}</p>
          <button
            type="button"
            className={estilosDoMes.botaoSecundario}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {resumo && !temLancamentos && (
        <TelaVazia
          icone={CalendarPlus}
          titulo="Nenhum lançamento neste período"
          texto="Os seus lançamentos aparecem somados aqui."
          acao={
            <Link to="/" className={estilosDoMes.botaoSecundario}>
              Lançar agora
            </Link>
          }
        />
      )}

      {resumo && temLancamentos && (
        <div className={styles.colunas}>
          <div className={styles.coluna}>
            <TotaisDoPeriodo opcao={opcao} resumo={resumo} />
            <MesAMes key={`${resumo.de}-${resumo.ate}`} meses={resumo.meses} />
          </div>
          <CategoriasDoPeriodo
            dados={categorias.dados}
            aoTentarDeNovo={categorias.tentarDeNovo}
          />
        </div>
      )}
    </ContextoDosValores>
  )
}
