import { ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { PreviaDaImportacao } from '../api/tipos.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import conta from '../conta/Conta.module.css'
import { EscolherArquivo } from '../importacao/EscolherArquivo.tsx'
import styles from '../importacao/Importacao.module.css'
import { IndicarColunas } from '../importacao/IndicarColunas.tsx'
import { ResumoDaPrevia } from '../importacao/ResumoDaPrevia.tsx'

type Etapa =
  | { nome: 'escolher' }
  | { nome: 'colunas'; arquivo: File; primeirasLinhas: string[][] }
  | { nome: 'revisar'; previa: PreviaDaImportacao }

/**
 * Importar extrato (#277, ADR-0038), em `/conta/importar`: escolher o arquivo, indicar as colunas
 * de um CSV desconhecido e revisar antes de salvar (#278). As etapas ficam no estado da tela, e
 * não no endereço: a prévia só existe na memória, e recarregar a página recomeça do arquivo.
 */
export function ImportarPagina() {
  const [etapa, setEtapa] = useState<Etapa>({ nome: 'escolher' })
  const recomecar = () => setEtapa({ nome: 'escolher' })

  return (
    <>
      {etapa.nome === 'escolher' ? (
        <Link to="/conta" className={conta.voltar}>
          <ChevronLeft size={20} aria-hidden="true" />
          Voltar para a Conta
        </Link>
      ) : (
        <button
          type="button"
          className={`${conta.voltar} ${styles.voltarComoBotao}`}
          onClick={recomecar}
        >
          <ChevronLeft size={20} aria-hidden="true" />
          Trocar o arquivo
        </button>
      )}
      <p className={styles.passo}>
        Passo {etapa.nome === 'revisar' ? 2 : 1} de 2
      </p>

      {etapa.nome === 'escolher' && (
        <>
          <CabecalhoPagina titulo="Importar extrato" />
          <EscolherArquivo
            aoLer={(_, previa) => setEtapa({ nome: 'revisar', previa })}
            aoPedirColunas={(arquivo, primeirasLinhas) =>
              setEtapa({ nome: 'colunas', arquivo, primeirasLinhas })
            }
          />
        </>
      )}

      {etapa.nome === 'colunas' && (
        <>
          <CabecalhoPagina titulo="Indicar as colunas" />
          <IndicarColunas
            arquivo={etapa.arquivo}
            primeirasLinhas={etapa.primeirasLinhas}
            aoLer={(previa) => setEtapa({ nome: 'revisar', previa })}
          />
        </>
      )}

      {etapa.nome === 'revisar' && (
        <>
          <CabecalhoPagina titulo="Revisar lançamentos" />
          <ResumoDaPrevia previa={etapa.previa} />
          <p className={conta.texto}>
            O extrato foi lido. A revisão, para escolher o que salvar, chega na
            próxima atualização do app.
          </p>
        </>
      )}
    </>
  )
}
