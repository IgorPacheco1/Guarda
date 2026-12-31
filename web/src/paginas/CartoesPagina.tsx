import { ChevronLeft, CreditCard, Eye, EyeOff, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Cartao } from '../api/tipos.ts'
import { AvisoSoParaVer } from '../cartoes/AvisoSoParaVer.tsx'
import { CartaoNaLista } from '../cartoes/CartaoNaLista.tsx'
import styles from '../cartoes/Cartoes.module.css'
import { mensagemDoErro } from '../cartoes/conexao.ts'
import { totalQueVence } from '../cartoes/faturas.ts'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import { TelaVazia } from '../componentes/TelaVazia.tsx'
import {
  formatarMes,
  hoje as calcularHoje,
  mesAtual,
} from '../formatacao/datas.ts'
import editar from '../lancamento/Editar.module.css'
import lancamento from '../lancamento/Lancamento.module.css'
import mes from '../mes/Mes.module.css'
import { Valor } from '../mes/Valor.tsx'
import { ContextoDosValores } from '../mes/valoresVisiveis.ts'
import { listarCartoesOuCopia } from '../offline/comCopia.ts'
import { useSemInternet } from '../offline/estado.ts'
import { FaixaSemInternet } from '../offline/FaixaSemInternet.tsx'
import { lerEsconderValores } from '../preferencias/esconderValores.ts'
import { useConsulta } from '../visaoGeral/useConsulta.ts'

/** O erro já chega pronto para a tela: o `useConsulta` só mostra a mensagem. */
async function buscarCartoes(): Promise<
  { cartoes: Cartao[] } | { erro: string }
> {
  try {
    return { cartoes: await listarCartoesOuCopia() }
  } catch (erro) {
    return { erro: mensagemDoErro(erro) }
  }
}

/**
 * Cartões de crédito (#406, protótipo 5 do M12): quanto vence no mês, somando os cartões, e cada um com
 * a situação da fatura e o limite usado. Os arquivados ficam no fim, separados.
 */
export function CartoesPagina() {
  const { dados, tentarDeNovo } = useConsulta(buscarCartoes, '')
  const [visiveis, setVisiveis] = useState(() => !lerEsconderValores())
  const valores = useMemo(
    () => ({ visiveis, alternar: () => setVisiveis((v) => !v) }),
    [visiveis],
  )
  const Olho = visiveis ? Eye : EyeOff
  const { semInternet } = useSemInternet()

  // A conexão voltou: busca de novo, sem a pessoa precisar tocar em nada.
  useEffect(() => {
    window.addEventListener('online', tentarDeNovo)
    return () => window.removeEventListener('online', tentarDeNovo)
  }, [tentarDeNovo])

  const resposta = dados.situacao === 'pronto' ? dados.resposta : null
  const cartoes = resposta && 'cartoes' in resposta ? resposta.cartoes : null
  const erro = resposta && 'erro' in resposta ? resposta.erro : null

  return (
    <ContextoDosValores value={valores}>
      <FaixaSemInternet />
      <Link to="/conta" className={editar.voltar}>
        <ChevronLeft aria-hidden="true" size={20} />
        Voltar
      </Link>
      <div className={styles.topo}>
        <CabecalhoPagina titulo="Cartões" />
        {cartoes && cartoes.length > 0 && (
          <div className={styles.acoes}>
            <button
              type="button"
              className={mes.olho}
              aria-label="Esconder valores"
              aria-pressed={!visiveis}
              onClick={valores.alternar}
            >
              <Olho size={20} aria-hidden="true" />
            </button>
            {!semInternet && (
              <Link to="/cartoes/novo" className={styles.novoCartao}>
                <Plus aria-hidden="true" size={18} />
                Novo cartão
              </Link>
            )}
          </div>
        )}
      </div>

      {semInternet && cartoes && (
        <AvisoSoParaVer>
          Sem internet dá para ver os cartões e as faturas. Para cadastrar ou
          editar, conecte-se.
        </AvisoSoParaVer>
      )}

      {dados.situacao === 'carregando' && (
        <p className={mes.mensagem} role="status">
          Carregando os cartões…
        </p>
      )}

      {erro && (
        <div className={editar.estado}>
          <p role="alert">{erro}</p>
          <button
            type="button"
            className={lancamento.botaoSecundario}
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {cartoes?.length === 0 && (
        <TelaVazia
          icone={CreditCard}
          titulo="Nenhum cartão ainda"
          texto="Cadastre com um apelido e duas datas, e veja quanto vem na próxima fatura. O número do cartão nunca é pedido."
          acao={
            !semInternet && (
              <Link to="/cartoes/novo" className={styles.novoCartao}>
                <Plus aria-hidden="true" size={18} />
                Novo cartão
              </Link>
            )
          }
        />
      )}

      {cartoes && cartoes.length > 0 && (
        <ComCartoes cartoes={cartoes} soParaVer={semInternet} />
      )}
    </ContextoDosValores>
  )
}

function ComCartoes({
  cartoes,
  soParaVer,
}: {
  cartoes: Cartao[]
  soParaVer: boolean
}) {
  const hoje = calcularHoje()
  const total = totalQueVence(cartoes, mesAtual())
  const emUso = cartoes.filter((cartao) => !cartao.arquivado)
  const arquivados = cartoes.filter((cartao) => cartao.arquivado)

  return (
    <div className={styles.conteudo}>
      {total && (
        <dl className={styles.total}>
          <dt>
            Faturas que vencem em{' '}
            {formatarMes(total.mes).split(' ')[0].toLowerCase()}
          </dt>
          <dd>
            <Valor valor={total.total} />
          </dd>
        </dl>
      )}

      {emUso.length > 0 && (
        <ul className={styles.lista} aria-label="Cartões em uso">
          {emUso.map((cartao) => (
            <CartaoNaLista
              key={cartao.id}
              cartao={cartao}
              hoje={hoje}
              soParaVer={soParaVer}
            />
          ))}
        </ul>
      )}

      <p className={styles.explicacao}>
        As compras já contam como gasto no mês em que foram feitas. Pagar a
        fatura não soma de novo.
      </p>

      {arquivados.length > 0 && (
        <section className={styles.arquivados} aria-labelledby="arquivados">
          <h2 id="arquivados" className={styles.tituloDosArquivados}>
            Arquivados
          </h2>
          <ul className={styles.lista}>
            {arquivados.map((cartao) => (
              <CartaoNaLista
                key={cartao.id}
                cartao={cartao}
                hoje={hoje}
                soParaVer={soParaVer}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
