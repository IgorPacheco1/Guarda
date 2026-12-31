import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { AvisoSoParaVer } from '../cartoes/AvisoSoParaVer.tsx'
import { CartaoDaFatura } from '../cartoes/CartaoDaFatura.tsx'
import { ComprasDaFatura } from '../cartoes/ComprasDaFatura.tsx'
import styles from '../cartoes/Fatura.module.css'
import { useFatura } from '../cartoes/useFatura.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { formatarMes, mesValido, mesVizinho } from '../formatacao/datas.ts'
import editar from '../lancamento/Editar.module.css'
import lancamento from '../lancamento/Lancamento.module.css'
import mes from '../mes/Mes.module.css'
import { ContextoDosValores } from '../mes/valoresVisiveis.ts'
import { useSemInternet } from '../offline/estado.ts'
import { FaixaSemInternet } from '../offline/FaixaSemInternet.tsx'
import { lerEsconderValores } from '../preferencias/esconderValores.ts'

/** O que quem abre a tela manda junto. */
type EstadoRecebido = {
  voltarPara?: string
  esconderValores?: boolean
} | null

/**
 * A fatura de um cartão (#408, protótipo 8 do M12): `/cartoes/:id?fatura=2027-01`. As setas passam de uma
 * fatura para outra; o mês fica no endereço, como na tela do Mês, para voltar de um lançamento ao mesmo
 * lugar. Sem ele, abre a que falta pagar ou a aberta.
 */
export function FaturaPagina() {
  const { id = '' } = useParams()
  const [parametros, setParametros] = useSearchParams()
  const pedida = parametros.get('fatura')
  const { semInternet } = useSemInternet()
  const { cartao, estado, recarregar, trocarFatura } = useFatura(
    id,
    mesValido(pedida) ? pedida : null,
  )

  // Quem escondeu os valores em Cartões chega aqui com eles escondidos.
  const { state } = useLocation()
  const recebido = state as EstadoRecebido
  const [visiveis, setVisiveis] = useState(
    () => !recebido?.esconderValores && !lerEsconderValores(),
  )
  const valores = useMemo(
    () => ({ visiveis, alternar: () => setVisiveis((v) => !v) }),
    [visiveis],
  )

  useEffect(() => {
    window.addEventListener('online', recarregar)
    return () => window.removeEventListener('online', recarregar)
  }, [recarregar])

  // O mês do endereço aparece na hora; sem ele, só quando a API disser qual é.
  const mesDaTela = mesValido(pedida)
    ? pedida
    : estado.situacao === 'pronto'
      ? estado.fatura.mes
      : null
  const irPara = (passo: number) => {
    if (mesDaTela) {
      setParametros(
        { fatura: mesVizinho(mesDaTela, passo) },
        { replace: true, state },
      )
    }
  }

  return (
    <ContextoDosValores value={valores}>
      <FaixaSemInternet />
      {/* Quem veio do Mês ou das Contas (#409) volta para lá. */}
      <Link to={recebido?.voltarPara ?? '/cartoes'} className={editar.voltar}>
        <ChevronLeft aria-hidden="true" size={20} />
        {recebido?.voltarPara ? 'Voltar' : 'Voltar para Cartões'}
      </Link>
      <div className={styles.topo}>
        <CabecalhoPagina titulo={cartao?.apelido ?? 'Fatura'} />
        {cartao && !semInternet && (
          <Link
            to={`/cartoes/${cartao.id}/editar`}
            className={styles.editar}
            aria-label="Editar cartão"
          >
            <Pencil size={20} aria-hidden="true" />
          </Link>
        )}
      </div>

      {semInternet && (
        <AvisoSoParaVer>
          Sem internet dá para ver a fatura e lançar. Para marcar como paga,
          conecte-se. O que espera envio entra aqui quando a conexão voltar.
        </AvisoSoParaVer>
      )}

      {mesDaTela && estado.situacao !== 'naoEncontrado' && (
        <div className={styles.navegacao} role="group" aria-label="Fatura">
          <button
            type="button"
            className={mes.seta}
            aria-label="Fatura anterior"
            onClick={() => irPara(-1)}
          >
            <ChevronLeft size={24} aria-hidden="true" />
          </button>
          <h2 className={styles.mesDaFatura}>{formatarMes(mesDaTela)}</h2>
          <button
            type="button"
            className={mes.seta}
            aria-label="Próxima fatura"
            onClick={() => irPara(1)}
          >
            <ChevronRight size={24} aria-hidden="true" />
          </button>
        </div>
      )}

      {estado.situacao === 'carregando' && (
        <p className={mes.mensagem} role="status">
          Carregando a fatura…
        </p>
      )}

      {estado.situacao === 'naoEncontrado' && (
        <div className={editar.estado}>
          <p>Cartão não encontrado. Ele pode ter sido excluído.</p>
          <Link to="/cartoes">Ir para Cartões</Link>
        </div>
      )}

      {estado.situacao === 'erro' && (
        <div className={editar.estado}>
          <p role="alert">{estado.mensagem}</p>
          <button
            type="button"
            className={lancamento.botaoSecundario}
            onClick={recarregar}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {estado.situacao === 'pronto' && (
        <div className={styles.conteudo}>
          <CartaoDaFatura
            fatura={estado.fatura}
            soParaVer={semInternet}
            aoMudar={trocarFatura}
          />
          <ComprasDaFatura compras={estado.fatura.compras} />
          {cartao && !cartao.arquivado && (
            <>
              <Link to={`/?cartao=${cartao.id}`} className={styles.lancar}>
                Lançar compra neste cartão
              </Link>
              {/* O arquivo do banco, já com o cartão e o mês escolhidos (#410). */}
              {!semInternet && (
                <Link
                  to={`/conta/importar?cartao=${cartao.id}&fatura=${estado.fatura.mes}`}
                  className={styles.lancar}
                >
                  Importar esta fatura
                </Link>
              )}
            </>
          )}
        </div>
      )}
    </ContextoDosValores>
  )
}
