import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  Target,
} from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { buscarOrcamento, definirLimite } from '../api/orcamento.ts'
import type { Orcamento } from '../api/tipos.ts'
import { Aviso, type DadosDoAviso } from '../componentes/Aviso.tsx'
import { TelaVazia } from '../componentes/TelaVazia.tsx'
import {
  formatarMes,
  mesAtual,
  mesVizinho,
  type Mes,
} from '../formatacao/datas.ts'
import mesStyles from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import {
  FolhaDoLimite,
  type CategoriaDaFolha,
  type ModoDoLimite,
} from './FolhaDoLimite.tsx'
import { LinhaDoLimite } from './LinhaDoLimite.tsx'
import styles from './Planejar.module.css'
import { useOrcamento } from './useOrcamento.ts'

/** Até onde dá para planejar: o mesmo limite da API (ADR-0046). */
const MESES_A_FRENTE = 12

/**
 * O orçamento do mês (#440): o total, cada categoria com limite e o botão para definir mais um. As setas
 * trocam de mês. Num mês que já acabou nada muda: dá só para ver.
 */
export function OrcamentoDoMes({
  mes,
  aoMudarDeMes,
}: {
  mes: Mes
  aoMudarDeMes: (mes: Mes) => void
}) {
  const { dados, tentarDeNovo, trocar } = useOrcamento(mes)
  const [folha, setFolha] = useState<ModoDoLimite | null>(null)
  const [aviso, setAviso] = useState<DadosDoAviso | null>(null)
  const fecharAviso = useCallback(() => setAviso(null), [])
  const titulo = useRef<HTMLHeadingElement>(null)

  const atual = mesAtual()
  const acabou = mes < atual
  const nomeDoMes = formatarMes(mes)
  const orcamento = dados.situacao === 'pronto' ? dados.resposta : null
  const categorias = orcamento?.categorias ?? []

  function aoSalvar(novo: Orcamento, categoria: CategoriaDaFolha) {
    trocar(novo)
    setFolha(null)
    setAviso({ mensagem: `Limite de ${categoria.nome} salvo.` })
  }

  /** Busca o orçamento sem o limite; o aviso deixa voltar atrás com o mesmo valor. */
  function aoTirar(categoria: CategoriaDaFolha) {
    const antes = categorias.find((c) => c.id === categoria.id)?.limite
    setFolha(null)
    // A linha que abriu a folha some: o foco vai para o título, e não para o começo da página.
    setTimeout(() => titulo.current?.focus())
    buscarOrcamento(mes).then(trocar, tentarDeNovo)
    setAviso({
      mensagem: `Limite de ${categoria.nome} tirado.`,
      acao:
        antes === undefined
          ? undefined
          : {
              rotulo: 'Desfazer',
              aoClicar: () => {
                setAviso(null)
                definirLimite(mes, categoria.id, antes).then(trocar, () =>
                  setAviso({
                    mensagem:
                      'Não foi possível desfazer. Defina o limite de novo.',
                  }),
                )
              },
            },
    })
  }

  return (
    <section className={styles.cartao} aria-labelledby="titulo-do-orcamento">
      <div className={styles.topo}>
        <h2
          ref={titulo}
          id="titulo-do-orcamento"
          className={mesStyles.tituloDoResumo}
          tabIndex={-1}
        >
          Orçamento
        </h2>
        {!acabou && categorias.length > 0 && (
          <button
            type="button"
            className={styles.novo}
            onClick={() => setFolha({ tipo: 'novo' })}
          >
            <Plus size={18} aria-hidden="true" />
            Novo limite
          </button>
        )}
      </div>

      <div className={styles.seletor}>
        <button
          type="button"
          className={mesStyles.seta}
          aria-label="Mês anterior"
          onClick={() => aoMudarDeMes(mesVizinho(mes, -1))}
        >
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <span aria-live="polite">{nomeDoMes}</span>
        <button
          type="button"
          className={mesStyles.seta}
          aria-label="Próximo mês"
          disabled={mes >= mesVizinho(atual, MESES_A_FRENTE)}
          onClick={() => aoMudarDeMes(mesVizinho(mes, 1))}
        >
          <ChevronRight size={24} aria-hidden="true" />
        </button>
      </div>

      {dados.situacao === 'carregando' && (
        <p className={mesStyles.mensagem} role="status">
          Carregando o orçamento…
        </p>
      )}

      {dados.situacao === 'erro' && (
        <div className={mesStyles.vazio} role="alert">
          <p className={mesStyles.mensagem}>{dados.mensagem}</p>
          <button
            type="button"
            className={mesStyles.botaoSecundario}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {orcamento && categorias.length === 0 && acabou && (
        <p className={mesStyles.mensagem}>
          Você não tinha limites em {nomeDoMes.toLowerCase()}.
        </p>
      )}

      {orcamento && categorias.length === 0 && !acabou && (
        <TelaVazia
          icone={Target}
          titulo="Quanto você quer gastar?"
          texto="Escolha uma categoria e um limite por mês. O Guardá mostra quanto ainda resta e avisa antes de passar."
          acao={
            <button
              type="button"
              className={styles.definirPrimeiro}
              onClick={() => setFolha({ tipo: 'novo' })}
            >
              Definir um limite
            </button>
          }
        />
      )}

      {orcamento && categorias.length > 0 && (
        <>
          <Total orcamento={orcamento} acabou={acabou} />
          <ul className={styles.lista}>
            {categorias.map((categoria) => (
              <li key={categoria.id}>
                <LinhaDoLimite
                  categoria={categoria}
                  mes={mes}
                  acabou={acabou}
                  aoEditar={({ id, nome, limite }) =>
                    setFolha({
                      tipo: 'mudar',
                      categoria: { id, nome },
                      valor: limite,
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </>
      )}

      {folha && (
        <FolhaDoLimite
          modo={folha}
          mes={mes}
          comLimite={categorias.map(({ id }) => id)}
          aoSalvar={aoSalvar}
          aoTirar={aoTirar}
          aoFechar={() => setFolha(null)}
        />
      )}
      {aviso && <Aviso {...aviso} aoFechar={fecharAviso} />}
    </section>
  )
}

function Total({
  orcamento,
  acabou,
}: {
  orcamento: Orcamento
  acabou: boolean
}) {
  const { visiveis, alternar } = useValoresVisiveis()
  const passou = orcamento.resta < 0
  const rotulo = passou
    ? 'Passou do orçamento'
    : acabou
      ? 'Sobrou do orçamento'
      : 'Ainda dá para gastar'
  const Olho = visiveis ? Eye : EyeOff
  return (
    <div>
      <div className={styles.topo}>
        <span className={styles.rotulo}>{rotulo}</span>
        <button
          type="button"
          className={mesStyles.olho}
          aria-label="Esconder valores"
          aria-pressed={!visiveis}
          onClick={alternar}
        >
          <Olho size={20} aria-hidden="true" />
        </button>
      </div>
      <p className={`${styles.total} ${passou ? styles.totalQuePassou : ''}`}>
        <Valor valor={Math.abs(orcamento.resta)} />
      </p>
      <p className={styles.rotulo}>
        <Valor valor={orcamento.gasto} /> de <Valor valor={orcamento.limite} />
      </p>
    </div>
  )
}
