import { ChevronLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useBlocker, useSearchParams } from 'react-router'
import type { FaturaDoArquivo } from '../api/importacao.ts'
import type { ImportacaoConcluida, PreviaDaImportacao } from '../api/tipos.ts'
import { useCartoes } from '../cartoes/useCartoes.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import conta from '../conta/Conta.module.css'
import { mesValido, type Mes } from '../formatacao/datas.ts'
import type { Destino } from '../importacao/destino.ts'
import { ConfirmarSaida } from '../importacao/ConfirmarSaida.tsx'
import { EscolhaDoDestino } from '../importacao/EscolhaDoDestino.tsx'
import { EscolherArquivo } from '../importacao/EscolherArquivo.tsx'
import { ImportacaoConcluida as Concluida } from '../importacao/ImportacaoConcluida.tsx'
import styles from '../importacao/Importacao.module.css'
import { IndicarColunas } from '../importacao/IndicarColunas.tsx'
import { RevisarLancamentos } from '../importacao/RevisarLancamentos.tsx'

type Etapa =
  | { nome: 'escolher' }
  | { nome: 'colunas'; arquivo: File; primeirasLinhas: string[][] }
  | { nome: 'revisar'; previa: PreviaDaImportacao }
  | { nome: 'concluida'; resultado: ImportacaoConcluida; mes: Mes }

/**
 * Importar extrato (#277, ADR-0038), em `/conta/importar`: escolher o arquivo, indicar as colunas
 * de um CSV desconhecido, revisar e salvar (#278). As etapas ficam no estado da tela, e
 * não no endereço: a prévia só existe na memória, e recarregar a página recomeça do arquivo.
 *
 * Quem tem cartão diz antes de onde é o arquivo (#410). A tela da fatura abre esta já com o cartão e o mês
 * escolhidos (`?cartao=…&fatura=2027-01`).
 */
export function ImportarPagina() {
  const [etapa, setEtapa] = useState<Etapa>({ nome: 'escolher' })
  const [trocandoArquivo, setTrocandoArquivo] = useState(false)
  const cartoes = useCartoes().filter((cartao) => !cartao.arquivado)
  const [parametros] = useSearchParams()
  const [escolhido, setEscolhido] = useState<FaturaDoArquivo | null>(() => {
    const cartaoId = parametros.get('cartao')
    const fatura = parametros.get('fatura')
    return cartaoId && mesValido(fatura) ? { cartaoId, fatura } : null
  })
  const cartao = cartoes.find((c) => c.id === escolhido?.cartaoId)
  const destino: Destino | null =
    cartao && escolhido ? { cartao, fatura: escolhido.fatura } : null
  const naFatura = destino && escolhido
  const recomecar = () => {
    setTrocandoArquivo(false)
    setEtapa({ nome: 'escolher' })
  }

  // Na revisão, sair da tela perde o que foi lido: pergunta antes (#278). O `useBlocker` segura a
  // navegação dentro do app; o `beforeunload`, fechar ou recarregar a aba.
  const revisando = etapa.nome === 'revisar'
  const bloqueio = useBlocker(
    ({ currentLocation, nextLocation }) =>
      revisando && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (!revisando) return
    const avisar = (evento: BeforeUnloadEvent) => evento.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [revisando])

  return (
    <>
      {etapa.nome === 'escolher' || etapa.nome === 'concluida' ? (
        <Link to="/conta" className={conta.voltar}>
          <ChevronLeft size={20} aria-hidden="true" />
          Voltar para a Conta
        </Link>
      ) : (
        <button
          type="button"
          className={`${conta.voltar} ${styles.voltarComoBotao}`}
          onClick={revisando ? () => setTrocandoArquivo(true) : recomecar}
        >
          <ChevronLeft size={20} aria-hidden="true" />
          Trocar o arquivo
        </button>
      )}
      {etapa.nome !== 'concluida' && (
        <p className={styles.passo}>
          Passo {etapa.nome === 'revisar' ? 2 : 1} de 2
        </p>
      )}

      {etapa.nome === 'escolher' && (
        <>
          <CabecalhoPagina titulo="Importar extrato" />
          <EscolherArquivo
            naFatura={naFatura}
            aoLer={(_, previa) => setEtapa({ nome: 'revisar', previa })}
            aoPedirColunas={(arquivo, primeirasLinhas) =>
              setEtapa({ nome: 'colunas', arquivo, primeirasLinhas })
            }
          >
            {cartoes.length > 0 && (
              <EscolhaDoDestino
                cartoes={cartoes}
                escolhido={escolhido}
                aoEscolher={setEscolhido}
              />
            )}
          </EscolherArquivo>
        </>
      )}

      {etapa.nome === 'colunas' && (
        <>
          <CabecalhoPagina titulo="Indicar as colunas" />
          <IndicarColunas
            arquivo={etapa.arquivo}
            primeirasLinhas={etapa.primeirasLinhas}
            naFatura={naFatura}
            aoLer={(previa) => setEtapa({ nome: 'revisar', previa })}
          />
        </>
      )}

      {etapa.nome === 'revisar' && (
        <>
          <CabecalhoPagina titulo="Revisar lançamentos" />
          <RevisarLancamentos
            previa={etapa.previa}
            destino={destino}
            temCartoes={cartoes.length > 0}
            aoTrocar={() => setTrocandoArquivo(true)}
            aoSalvar={(resultado, mes) =>
              setEtapa({ nome: 'concluida', resultado, mes })
            }
          />
        </>
      )}

      {etapa.nome === 'concluida' && (
        <>
          <CabecalhoPagina titulo="Importação concluída" />
          <Concluida
            resultado={etapa.resultado}
            mes={etapa.mes}
            destino={destino}
            aoImportarOutro={recomecar}
          />
        </>
      )}

      {bloqueio.state === 'blocked' && (
        <ConfirmarSaida
          aoSair={() => bloqueio.proceed()}
          aoFicar={() => bloqueio.reset()}
        />
      )}
      {trocandoArquivo && (
        <ConfirmarSaida
          aoSair={recomecar}
          aoFicar={() => setTrocandoArquivo(false)}
        />
      )}
    </>
  )
}
