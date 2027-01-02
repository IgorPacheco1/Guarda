import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ErroDaApi } from '../api/cliente.ts'
import { definirLimite, tirarLimite } from '../api/orcamento.ts'
import type { Categoria, Orcamento } from '../api/tipos.ts'
import folhas from '../categorias/Categorias.module.css'
import { useCategorias } from '../categorias/useCategorias.ts'
import formulario from '../componentes/Formulario.module.css'
import { IconeDaCategoria } from '../componentes/IconeDaCategoria.tsx'
import { formatarMes, mesAtual, type Mes } from '../formatacao/datas.ts'
import importacao from '../importacao/Importacao.module.css'
import { CampoValor } from '../lancamento/CampoValor.tsx'
import { valorParaApi } from '../lancamento/valor.ts'
import { Valor } from '../mes/Valor.tsx'
import { useConsulta } from '../visaoGeral/useConsulta.ts'
import { buscarMesesAnteriores, gastoNaCategoria } from './gastoAnterior.ts'
import styles from './Planejar.module.css'

/** O que a folha precisa saber da categoria. */
export type CategoriaDaFolha = Pick<Categoria, 'id' | 'nome'>

/** Um limite novo (a folha pergunta a categoria) ou o que já existe. */
export type ModoDoLimite =
  | { tipo: 'novo' }
  | { tipo: 'mudar'; categoria: CategoriaDaFolha; valor: number }

type Props = {
  modo: ModoDoLimite
  mes: Mes
  /** As categorias que já têm limite no mês: não entram na lista das novas. */
  comLimite: string[]
  aoSalvar: (orcamento: Orcamento, categoria: CategoriaDaFolha) => void
  aoTirar: (categoria: CategoriaDaFolha) => void
  aoFechar: () => void
}

/**
 * Folha para definir, mudar ou tirar o limite de uma categoria (#440, protótipo 3 do M13). Num limite
 * novo, primeiro a pessoa escolhe a categoria, e depois o valor, sem sair de Planejar. Como as outras
 * folhas, é um `<dialog>` com `showModal()` (#192) e não chama `close()` ao sair (#215).
 */
export function FolhaDoLimite({
  modo,
  mes,
  comLimite,
  aoSalvar,
  aoTirar,
  aoFechar,
}: Props) {
  const folha = useRef<HTMLDialogElement>(null)
  const [escolhida, setEscolhida] = useState<CategoriaDaFolha | null>(
    modo.tipo === 'mudar' ? modo.categoria : null,
  )

  useEffect(() => {
    const quemAbriu = document.activeElement
    folha.current?.showModal()
    return () => {
      if (quemAbriu instanceof HTMLElement) quemAbriu.focus()
    }
  }, [])

  const fechar = () => folha.current?.close()

  return (
    <dialog
      ref={folha}
      className={folhas.folha}
      aria-labelledby="titulo-do-limite"
      onClose={aoFechar}
    >
      {escolhida ? (
        <ValorDoLimite
          categoria={escolhida}
          valorAtual={modo.tipo === 'mudar' ? modo.valor : null}
          mes={mes}
          aoSalvar={aoSalvar}
          aoTirar={aoTirar}
          aoCancelar={fechar}
        />
      ) : (
        <EscolhaDaCategoria
          comLimite={comLimite}
          aoEscolher={setEscolhida}
          aoCancelar={fechar}
        />
      )}
    </dialog>
  )
}

function EscolhaDaCategoria({
  comLimite,
  aoEscolher,
  aoCancelar,
}: {
  comLimite: string[]
  aoEscolher: (categoria: CategoriaDaFolha) => void
  aoCancelar: () => void
}) {
  // As mais usadas primeiro, como na tela de lançar (#97): são as que mais pedem um limite.
  const { estado, tentarDeNovo } = useCategorias('USO')
  const livres =
    estado.situacao === 'pronto'
      ? estado.categorias.filter(
          ({ id, tipo }) => tipo === 'DESPESA' && !comLimite.includes(id),
        )
      : []

  return (
    <div className={folhas.formularioDaFolha}>
      <div>
        <h2 id="titulo-do-limite" className={folhas.tituloDaFolha}>
          Novo limite
        </h2>
        <p className={folhas.dica}>Para qual categoria?</p>
      </div>

      {estado.situacao === 'carregando' && (
        <p className={folhas.dica} role="status">
          Carregando categorias…
        </p>
      )}
      {estado.situacao === 'erro' && (
        <>
          <p className={formulario.erro} role="alert">
            {estado.mensagem}
          </p>
          <button
            type="button"
            className={formulario.botaoSecundario}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </>
      )}
      {estado.situacao === 'pronto' && livres.length === 0 && (
        <p className={folhas.dica}>
          Todas as suas categorias de despesa já têm limite.
        </p>
      )}
      {livres.length > 0 && (
        <ul
          className={importacao.listaDeCategorias}
          aria-label="Categorias de despesa"
        >
          {livres.map((categoria) => (
            <li key={categoria.id}>
              <button
                type="button"
                className={importacao.opcaoDeCategoria}
                onClick={() => aoEscolher(categoria)}
              >
                <IconeDaCategoria
                  icone={categoria.icone}
                  cor={categoria.cor}
                  tamanho="pequeno"
                />
                <span>{categoria.nome}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        className={formulario.botaoSecundario}
        onClick={aoCancelar}
      >
        Cancelar
      </button>
    </div>
  )
}

function ValorDoLimite({
  categoria,
  valorAtual,
  mes,
  aoSalvar,
  aoTirar,
  aoCancelar,
}: {
  categoria: CategoriaDaFolha
  /** O limite de agora, ou `null` se é novo. */
  valorAtual: number | null
  mes: Mes
  aoSalvar: Props['aoSalvar']
  aoTirar: Props['aoTirar']
  aoCancelar: () => void
}) {
  const campo = useRef<HTMLInputElement>(null)
  const [digitos, setDigitos] = useState(
    valorAtual === null ? '' : String(Math.round(valorAtual * 100)),
  )
  const [erro, setErro] = useState<string>()
  const [enviando, setEnviando] = useState(false)

  // Ao escolher a categoria, o botão tocado some: o foco vai para o campo, e o teclado abre.
  useEffect(() => {
    campo.current?.focus()
  }, [])

  async function enviar(pedido: () => Promise<void>) {
    setErro(undefined)
    setEnviando(true)
    try {
      await pedido()
    } catch (falha) {
      setErro(mensagemDoErro(falha))
      setEnviando(false)
    }
  }

  function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valor = valorParaApi(digitos)
    if (valor === 0) {
      setErro('Informe um valor maior que zero.')
      campo.current?.focus()
      return
    }
    void enviar(async () =>
      aoSalvar(await definirLimite(mes, categoria.id, valor), categoria),
    )
  }

  const nomeDoMes = formatarMes(mes).toLowerCase()
  return (
    <form
      className={folhas.formularioDaFolha}
      onSubmit={salvar}
      noValidate
      aria-labelledby="titulo-do-limite"
    >
      <h2 id="titulo-do-limite" className={folhas.tituloDaFolha}>
        Limite de {categoria.nome}
      </h2>

      <CampoValor
        ref={campo}
        rotulo="Quanto quer gastar por mês"
        digitos={digitos}
        aoMudar={setDigitos}
        erro={erro}
      />

      <AjudaParaEscolher categoriaId={categoria.id} />

      <p className={folhas.dica}>
        Vale de {nomeDoMes} em diante, todo mês, até você mudar. O que sobrar
        não passa para o mês seguinte.
      </p>

      <div className={folhas.botoesDaFolha}>
        <button
          type="submit"
          className={formulario.botaoPrincipal}
          disabled={enviando}
        >
          {enviando ? 'Salvando…' : 'Salvar limite'}
        </button>
        <button
          type="button"
          className={formulario.botaoSecundario}
          onClick={aoCancelar}
          disabled={enviando}
        >
          Cancelar
        </button>
        {valorAtual !== null && (
          // Sem perguntar antes: o aviso que aparece depois tem "Desfazer".
          <button
            type="button"
            className={formulario.botaoPerigo}
            onClick={() =>
              void enviar(async () => {
                await tirarLimite(mes, categoria.id)
                aoTirar(categoria)
              })
            }
            disabled={enviando}
          >
            Tirar o limite
          </button>
        )}
      </div>
    </form>
  )
}

/**
 * O que a pessoa gastou na categoria nos últimos meses. É só uma ajuda: se não carregar, ou não houver
 * gasto, a folha segue sem ela.
 */
function AjudaParaEscolher({ categoriaId }: { categoriaId: string }) {
  const mesDeHoje = mesAtual()
  const consulta = useMemo(
    () => () => buscarMesesAnteriores(mesDeHoje),
    [mesDeHoje],
  )
  const { dados } = useConsulta(consulta, '')
  const gasto =
    dados.situacao === 'pronto'
      ? gastoNaCategoria(dados.resposta, categoriaId)
      : null
  if (!gasto) return null

  return (
    <section className={styles.ajuda} aria-labelledby="titulo-da-ajuda">
      <h3 id="titulo-da-ajuda" className={styles.tituloDaAjuda}>
        Para ajudar: o que você gastou
      </h3>
      <dl className={styles.mesesDaAjuda}>
        {gasto.meses.map(({ mes, total }) => (
          <div key={mes}>
            <dt>{formatarMes(mes).split(' ')[0]}</dt>
            <dd>
              <Valor valor={total} />
            </dd>
          </div>
        ))}
      </dl>
      {gasto.meses.length > 1 && (
        <p className={styles.media}>
          Média de <Valor valor={gasto.media} /> por mês
        </p>
      )}
    </section>
  )
}

function mensagemDoErro(erro: unknown): string {
  if (!(erro instanceof ErroDaApi)) return 'Algo deu errado. Tente de novo.'
  if (erro.status === 0) {
    return 'Sem conexão. Para mudar o limite, é preciso internet.'
  }
  // Um erro de campo da API (o mês, a categoria) explica melhor do que o texto geral.
  return erro.erros[0]?.mensagem ?? erro.detalhe
}
