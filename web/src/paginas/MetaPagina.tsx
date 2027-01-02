import { ChevronLeft, Pencil } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ErroDaApi } from '../api/cliente.ts'
import { buscarMeta } from '../api/metas.ts'
import type { Meta } from '../api/tipos.ts'
import { classeDaCor } from '../categorias/corDaCategoria.ts'
import { Aviso } from '../componentes/Aviso.tsx'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import estilosDaConta from '../conta/Conta.module.css'
import editar from '../lancamento/Editar.module.css'
import { BotaoDoOlho } from '../mes/BotaoDoOlho.tsx'
import mesStyles from '../mes/Mes.module.css'
import { useValoresDaTela } from '../mes/useValoresDaTela.ts'
import { Valor } from '../mes/Valor.tsx'
import { ContextoDosValores } from '../mes/valoresVisiveis.ts'
import { GuardarERetirar } from '../metas/GuardarERetirar.tsx'
import { MetaAlcancada } from '../metas/MetaAlcancada.tsx'
import styles from '../metas/Metas.module.css'
import { MovimentosDaMeta } from '../metas/MovimentosDaMeta.tsx'
import { RitmoDaMeta } from '../metas/RitmoDaMeta.tsx'
import { useMovimentar } from '../metas/useMovimentar.ts'
import planejar from '../planejar/Planejar.module.css'
import { useConsulta } from '../visaoGeral/useConsulta.ts'

/** `null`: a meta não existe, ou é de outra pessoa (a API não diferencia, ADR-0026). */
async function buscarOuNada(id: string): Promise<Meta | null> {
  try {
    return await buscarMeta(id)
  } catch (erro) {
    if (erro instanceof ErroDaApi && erro.status === 404) return null
    throw erro
  }
}

/** Uma meta (`/planejar/metas/:id`, #444, protótipo 5 do M13): o progresso, o ritmo e os movimentos. */
export function MetaPagina() {
  const { id = '' } = useParams()
  const consulta = useMemo(() => () => buscarOuNada(id), [id])
  const { dados, tentarDeNovo } = useConsulta(
    consulta,
    'Não foi possível carregar a meta.',
  )
  const valores = useValoresDaTela()

  // Depois de guardar, a API devolve a meta com o total novo: a tela não precisa carregar de novo.
  const [mudada, setMudada] = useState<Meta | null>(null)

  useEffect(() => {
    const buscarDeNovo = () => {
      setMudada(null)
      tentarDeNovo()
    }
    window.addEventListener('online', buscarDeNovo)
    return () => window.removeEventListener('online', buscarDeNovo)
  }, [tentarDeNovo])

  const mudou = mudada?.id === id ? mudada : null
  const meta =
    mudou ?? (dados.situacao === 'pronto' ? dados.resposta : undefined)
  return (
    <ContextoDosValores value={valores}>
      <Link
        to="/planejar"
        state={{ esconderValores: !valores.visiveis }}
        className={estilosDaConta.voltar}
      >
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar para Planejar
      </Link>

      {!meta && <CabecalhoPagina titulo="Meta" />}

      {!meta && dados.situacao === 'carregando' && (
        <p className={mesStyles.mensagem} role="status">
          Carregando a meta…
        </p>
      )}

      {!meta && dados.situacao === 'erro' && (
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

      {meta === null && (
        <div className={editar.estado}>
          <p>Meta não encontrada. Ela pode ter sido excluída.</p>
          <Link to="/planejar">Ir para Planejar</Link>
        </div>
      )}

      {meta && (
        <div className={styles.conteudo}>
          <div className={planejar.cabecalho}>
            <CabecalhoPagina
              titulo={meta.nome}
              descricao={meta.arquivada ? 'Arquivada' : undefined}
            />
            <Link
              to={`/planejar/metas/${meta.id}/editar`}
              className={styles.editar}
              aria-label="Editar a meta"
            >
              <Pencil size={20} aria-hidden="true" />
            </Link>
          </div>
          <MetaEmUso key={meta.id} meta={meta} aoMudar={setMudada} />
        </div>
      )}
    </ContextoDosValores>
  )
}

/** O progresso, os botões de guardar e retirar e os movimentos (#445). */
function MetaEmUso({
  meta,
  aoMudar,
}: {
  meta: Meta
  aoMudar: (meta: Meta) => void
}) {
  const movimentar = useMovimentar(meta, aoMudar)
  return (
    <>
      {movimentar.chegou && (
        <MetaAlcancada
          meta={meta}
          desfazendo={movimentar.enviando}
          aoDesfazer={movimentar.desfazerOUltimo}
        />
      )}
      <Progresso meta={meta} />
      {!meta.arquivada && <GuardarERetirar meta={meta} {...movimentar} />}
      <p className={mesStyles.mensagem}>
        O Guardá só anota. Quem move o dinheiro é você, no seu banco.
      </p>
      <MovimentosDaMeta
        metaId={meta.id}
        versao={movimentar.versao}
        desfaziveis={movimentar.desfaziveis}
        enviando={movimentar.enviando}
        aoDesfazer={(id) => void movimentar.desfazer(id)}
      />
      {movimentar.aviso && (
        <Aviso {...movimentar.aviso} aoFechar={movimentar.fecharAviso} />
      )}
    </>
  )
}

function Progresso({ meta }: { meta: Meta }) {
  return (
    <section
      className={`${planejar.cartao} ${classeDaCor(meta.cor)}`}
      aria-label="Progresso"
    >
      <div>
        <div className={planejar.topo}>
          <span className={planejar.rotulo}>Guardado</span>
          <BotaoDoOlho />
        </div>
        <p className={planejar.total}>
          <Valor valor={meta.guardado} />
        </p>
        <p className={planejar.rotulo}>
          de <Valor valor={meta.valor} />
        </p>
      </div>
      <svg className={styles.trilho} aria-hidden="true">
        <rect
          className={styles.barra}
          width={`${Math.min(meta.percentual, 100)}%`}
          height="100%"
          rx="7"
        />
      </svg>
      <p className={styles.progresso}>
        <span>{Math.floor(meta.percentual)}%</span>{' '}
        {!meta.alcancada && (
          <span>
            Faltam <Valor valor={meta.falta} />
          </span>
        )}
      </p>
      <p className={styles.frase}>
        <RitmoDaMeta meta={meta} />
      </p>
    </section>
  )
}
