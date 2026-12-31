import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { Cartao } from '../api/tipos.ts'
import { AmostraDoCartao } from '../cartoes/AmostraDoCartao.tsx'
import { textoDaFatura } from '../cartoes/faturas.ts'
import { LinkDaFatura } from '../cartoes/LinkDaFatura.tsx'
import contas from '../contas/Contas.module.css'
import { hoje as calcularHoje } from '../formatacao/datas.ts'
import { listarCartoesOuCopia } from '../offline/comCopia.ts'
import styles from './Mes.module.css'
import { Valor } from './Valor.tsx'

/** Quantos cartões o bloco mostra; o resto fica no "Ver todos". */
const NO_BLOCO = 3

/** Os que têm fatura para pagar primeiro, a que vence antes no alto; depois, os outros. */
function emOrdem(cartoes: Cartao[]): Cartao[] {
  const vencimento = (cartao: Cartao) =>
    cartao.faturaAPagar?.vencimento ?? '9999'
  return cartoes
    .filter((cartao) => !cartao.arquivado)
    .sort((a, b) => vencimento(a).localeCompare(vencimento(b)))
}

/**
 * O bloco "Cartões" no Mês (#409, protótipo 1 do M12): cada cartão em uso com a fatura que falta pagar ou a
 * aberta. Tocar abre a fatura. Só no mês atual, porque mostra como as faturas estão agora.
 *
 * Sem internet, vem da cópia do aparelho (#411). Sem cartão, ou se só ele falhar, o bloco não aparece e o Mês continua como sempre foi.
 */
export function CartoesNoMes() {
  const [cartoes, setCartoes] = useState<Cartao[]>([])
  const [busca, setBusca] = useState(0)
  const recarregar = useCallback(() => setBusca((n) => n + 1), [])

  useEffect(() => {
    let ativo = true
    listarCartoesOuCopia()
      .then((lista) => {
        if (ativo) setCartoes(emOrdem(lista))
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [busca])

  useEffect(() => {
    window.addEventListener('online', recarregar)
    return () => window.removeEventListener('online', recarregar)
  }, [recarregar])

  if (cartoes.length === 0) return null
  const hoje = calcularHoje()
  const restantes = cartoes.length - NO_BLOCO

  return (
    <section className={styles.resumo} aria-labelledby="titulo-dos-cartoes">
      <div className={styles.topoDoResumo}>
        <h2 id="titulo-dos-cartoes" className={styles.tituloDoResumo}>
          Cartões
        </h2>
        <Link to="/cartoes" className={contas.verTodas}>
          Ver todos
        </Link>
      </div>
      <ul className={contas.listaDoCartao}>
        {cartoes.slice(0, NO_BLOCO).map((cartao) => {
          const fatura = cartao.faturaAPagar ?? cartao.faturaAberta
          return (
            <li key={cartao.id}>
              <LinkDaFatura
                fatura={{ cartaoId: cartao.id, mes: fatura.mes }}
                className={`${contas.linhaDoCartao} ${contas.linhaComLink}`}
              >
                <AmostraDoCartao cor={cartao.cor} />
                <div className={styles.textos}>
                  <span className={styles.categoria}>{cartao.apelido}</span>
                  <span
                    className={`${contas.situacao} ${
                      fatura.situacao === 'ATRASADA'
                        ? contas.situacaoAtrasada
                        : fatura.situacao === 'FECHADA'
                          ? contas.situacaoHoje
                          : ''
                    }`}
                  >
                    {textoDaFatura(fatura, hoje)}
                  </span>
                </div>
                <span className={styles.valor}>
                  <Valor valor={fatura.total} />
                </span>
              </LinkDaFatura>
            </li>
          )
        })}
      </ul>
      {restantes > 0 && (
        <p className={styles.mensagem}>
          Mais {restantes} {restantes === 1 ? 'cartão' : 'cartões'}
        </p>
      )}
    </section>
  )
}
