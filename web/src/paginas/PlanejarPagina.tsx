import { ChevronLeft } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import estilosDaConta from '../conta/Conta.module.css'
import { mesAtual, mesValido, type Mes } from '../formatacao/datas.ts'
import { BotaoDoOlho } from '../mes/BotaoDoOlho.tsx'
import { useValoresDaTela } from '../mes/useValoresDaTela.ts'
import { ContextoDosValores } from '../mes/valoresVisiveis.ts'
import { MetasNoPlanejar } from '../metas/MetasNoPlanejar.tsx'
import { OrcamentoDoMes } from '../planejar/OrcamentoDoMes.tsx'
import styles from '../planejar/Planejar.module.css'

/**
 * Planejar (#440): o orçamento do mês (ADR-0046) e as metas (#444, ADR-0047). O financiamento entra aqui
 * nas próximas issues do M13. Abre por um botão no Mês, e a navegação continua com 4 itens.
 *
 * O mês fica no endereço (/planejar?m=2027-01), como no Mês.
 */
export function PlanejarPagina() {
  const [parametros, setParametros] = useSearchParams()
  const m = parametros.get('m')
  const mes: Mes = mesValido(m) ? m : mesAtual()

  const valores = useValoresDaTela()

  return (
    <ContextoDosValores value={valores}>
      <Link to={`/mes?m=${mes}`} className={estilosDaConta.voltar}>
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar para o Mês
      </Link>
      {/* Um olho só, para todas as partes: quem tem metas e nenhum limite também precisa dele. */}
      <div className={styles.cabecalho}>
        <CabecalhoPagina titulo="Planejar" />
        <BotaoDoOlho />
      </div>
      <div className={styles.partes}>
        <OrcamentoDoMes
          mes={mes}
          // replace: trocar de mês não enche o histórico; "voltar" sai da tela.
          aoMudarDeMes={(novo) => setParametros({ m: novo }, { replace: true })}
        />
        <MetasNoPlanejar />
      </div>
    </ContextoDosValores>
  )
}
