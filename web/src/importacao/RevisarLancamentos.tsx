import { useState } from 'react'
import { confirmarImportacao } from '../api/importacao.ts'
import type { ImportacaoConcluida, PreviaDaImportacao } from '../api/tipos.ts'
import categorias from '../categorias/Categorias.module.css'
import { useCategorias } from '../categorias/useCategorias.ts'
import formulario from '../componentes/Formulario.module.css'
import type { Mes } from '../formatacao/datas.ts'
import { AvisoDoDestino } from './AvisoDoDestino.tsx'
import { naFatura, type Destino } from './destino.ts'
import { FolhaDeCategoria } from './FolhaDeCategoria.tsx'
import styles from './Importacao.module.css'
import { LinhaDaRevisao } from './LinhaDaRevisao.tsx'
import { mensagemDaImportacao } from './mensagens.ts'
import { ResumoDaPrevia } from './ResumoDaPrevia.tsx'
import {
  filtrar,
  iguais,
  itensDaPrevia,
  marcar,
  mesMaisRecente,
  paraSalvar,
  precisaRevisar,
  trocarCategoria,
  type FiltroDaRevisao,
} from './revisao.ts'

type Props = {
  previa: PreviaDaImportacao
  /** O cartão e a fatura (#410), ou `null` para o extrato da conta. */
  destino: Destino | null
  temCartoes: boolean
  aoTrocar: () => void
  aoSalvar: (resultado: ImportacaoConcluida, mes: Mes) => void
}

const FILTROS: { valor: FiltroDaRevisao; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'novos', rotulo: 'Novos' },
  { valor: 'revisar', rotulo: 'Revisar' },
]

/**
 * Passo 2 da importação (#278): a pessoa escolhe o que salvar e confere as categorias. Nada fica
 * no servidor até "Salvar" (ADR-0038): a revisão vive só nesta tela.
 */
export function RevisarLancamentos({
  previa,
  destino,
  temCartoes,
  aoTrocar,
  aoSalvar,
}: Props) {
  const [itens, setItens] = useState(() => itensDaPrevia(previa))
  const [filtro, setFiltro] = useState<FiltroDaRevisao>('todos')
  const [trocando, setTrocando] = useState<number>()
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string>()
  const { estado, tentarDeNovo } = useCategorias()

  const paraRevisar = itens.filter(precisaRevisar).length
  const contagem: Record<FiltroDaRevisao, number> = {
    todos: itens.length,
    novos: itens.length - paraRevisar,
    revisar: paraRevisar,
  }
  const marcados = itens.filter((item) => item.marcado).length
  const visiveis = filtrar(itens, filtro)
  const itemTrocando = itens.find((item) => item.chave === trocando)

  async function salvar() {
    const lancamentos = paraSalvar(itens)
    setErro(undefined)
    setSalvando(true)
    try {
      const resultado = await confirmarImportacao(
        lancamentos,
        naFatura(destino),
      )
      aoSalvar(resultado, mesMaisRecente(lancamentos))
    } catch (falha) {
      setErro(mensagemDaImportacao(falha))
      setSalvando(false)
    }
  }

  return (
    <div className={styles.revisao}>
      <ResumoDaPrevia previa={previa} destino={destino} />
      <AvisoDoDestino
        previa={previa}
        destino={destino}
        temCartoes={temCartoes}
        aoTrocar={aoTrocar}
      />

      <div
        className={`${categorias.alternador} ${styles.filtros}`}
        role="group"
        aria-label="Mostrar"
      >
        {FILTROS.map(({ valor, rotulo }) => (
          <button
            key={valor}
            type="button"
            className={categorias.opcao}
            aria-pressed={filtro === valor}
            onClick={() => setFiltro(valor)}
          >
            {rotulo} ({contagem[valor]})
          </button>
        ))}
      </div>

      {visiveis.length === 0 ? (
        <p className={styles.semItens}>
          {filtro === 'revisar'
            ? 'Nenhum lançamento parece repetido. Tudo novo!'
            : 'Todos os lançamentos deste extrato já parecem estar no app.'}
        </p>
      ) : (
        <ul
          className={styles.listaDaRevisao}
          aria-label="Lançamentos do extrato"
        >
          {visiveis.map((item) => (
            <LinhaDaRevisao
              key={item.chave}
              item={item}
              aoMarcar={(marcado) =>
                setItens((atuais) => marcar(atuais, item.chave, marcado))
              }
              aoTrocarCategoria={() => setTrocando(item.chave)}
            />
          ))}
        </ul>
      )}

      {/* Fica no pé da tela enquanto a lista rola. */}
      <div className={styles.barraDeSalvar}>
        {erro && (
          <p className={formulario.erro} role="alert">
            {erro}
          </p>
        )}
        {marcados === 0 && (
          <p className={styles.dicaDeSalvar}>
            Marque ao menos um lançamento para salvar.
          </p>
        )}
        <button
          type="button"
          className={`${formulario.botaoPrincipal} ${formulario.botaoLargo}`}
          disabled={marcados === 0 || salvando}
          onClick={() => void salvar()}
        >
          {salvando
            ? 'Salvando…'
            : `Salvar ${marcados} ${marcados === 1 ? 'lançamento' : 'lançamentos'}`}
        </button>
      </div>

      {itemTrocando && (
        <FolhaDeCategoria
          item={itemTrocando}
          iguais={iguais(itens, itemTrocando).length}
          estado={estado}
          aoTentarDeNovo={tentarDeNovo}
          aoEscolher={(categoria, nosIguais) => {
            setItens((atuais) =>
              trocarCategoria(atuais, itemTrocando.chave, categoria, nosIguais),
            )
            setTrocando(undefined)
          }}
          aoFechar={() => setTrocando(undefined)}
        />
      )}
    </div>
  )
}
