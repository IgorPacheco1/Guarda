import { ChevronLeft, CloudOff, Lock, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import formulario from '../componentes/Formulario.module.css'
import styles from '../conta/Conta.module.css'
import { LinhaDaConta } from '../conta/LinhaDaConta.tsx'
import {
  cancelarAtualizacaoDaCopia,
  pedirAtualizacaoDaCopia,
} from '../offline/atualizacao.ts'
import { apagarCopia } from '../offline/copia.ts'
import {
  mesesGuardadosEmTexto,
  quandoFoiGerada,
} from '../offline/textoDaFaixa.ts'
import { useCopiaNoAparelho } from '../offline/useCopiaNoAparelho.ts'
import {
  lerVerSemInternet,
  salvarVerSemInternet,
} from '../preferencias/verSemInternet.ts'

const numero = new Intl.NumberFormat('pt-BR')

function quantos(total: number, um: string, varios: string): string {
  return `${numero.format(total)} ${total === 1 ? um : varios}`
}

/**
 * Conta › Dados neste aparelho (#340, ADR-0041, protótipo aprovado): o que fica guardado para ver
 * o Mês, a Busca, as Contas e os Cartões sem internet, como é protegido, e o controle da pessoa sobre isso.
 *
 * - "Ver sem internet" vem ligado e é do aparelho (não volta a ligar ao sair). Desligar apaga a
 *   cópia e a chave na hora; ligar pede uma cópia nova.
 * - "Apagar dados deste aparelho" apaga só a cópia: não sai da conta nem mexe na fila. Com "Ver
 *   sem internet" ligado, uma cópia nova volta na próxima atualização.
 */
export function AparelhoPagina() {
  const copia = useCopiaNoAparelho()
  const [ligado, setLigado] = useState(lerVerSemInternet)
  const [confirmando, setConfirmando] = useState(false)
  const [apagando, setApagando] = useState(false)
  const [aviso, setAviso] = useState<string>()

  async function alternar() {
    const novo = !ligado
    setLigado(novo)
    salvarVerSemInternet(novo)
    setAviso(undefined)
    if (novo) {
      pedirAtualizacaoDaCopia({ imediata: true })
    } else {
      cancelarAtualizacaoDaCopia()
      await apagarCopia().catch(() => {})
    }
  }

  async function apagar() {
    setApagando(true)
    cancelarAtualizacaoDaCopia()
    await apagarCopia().catch(() => {})
    setApagando(false)
    setConfirmando(false)
    setAviso(
      ligado
        ? 'Os dados deste aparelho foram apagados. Uma cópia nova volta na próxima atualização.'
        : 'Os dados deste aparelho foram apagados.',
    )
  }

  return (
    <>
      <Link to="/conta" className={styles.voltar}>
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar para a Conta
      </Link>
      <CabecalhoPagina
        titulo="Dados neste aparelho"
        descricao="Para ver o Mês, a Busca, as Contas e os Cartões sem internet, o Guardá guarda uma cópia dos últimos 12 meses aqui."
      />

      <div className={styles.lista}>
        <LinhaDaConta
          icone={CloudOff}
          cor="laranja"
          titulo="Ver sem internet"
          subtitulo="Desligue num aparelho que não é seu"
          ids={{
            titulo: 'rotulo-sem-internet',
            subtitulo: 'dica-sem-internet',
          }}
        >
          <button
            type="button"
            role="switch"
            className={styles.chave}
            aria-checked={ligado}
            aria-labelledby="rotulo-sem-internet"
            aria-describedby="dica-sem-internet"
            onClick={() => void alternar()}
          >
            <span className={styles.bolinhaDaChave} />
          </button>
        </LinhaDaConta>
        <LinhaDaConta
          icone={RefreshCw}
          cor="anil"
          titulo={
            copia.situacao === 'guardada'
              ? `Atualizado ${quandoFoiGerada(copia.info.geradaEm)}`
              : copia.situacao === 'vazia'
                ? 'Nada guardado agora'
                : 'Conferindo o que está guardado…'
          }
          subtitulo={
            copia.situacao === 'guardada'
              ? [
                  mesesGuardadosEmTexto(copia.info.meses),
                  quantos(copia.lancamentos, 'lançamento', 'lançamentos'),
                  quantos(copia.contas, 'conta', 'contas'),
                  ...(copia.cartoes > 0
                    ? [quantos(copia.cartoes, 'cartão', 'cartões')]
                    : []),
                ].join(' · ')
              : ligado
                ? 'A cópia é baixada quando houver internet'
                : '"Ver sem internet" está desligado'
          }
        />
      </div>

      <section className={styles.grupo} aria-labelledby="secao-protecao">
        <h2 id="secao-protecao" className={styles.tituloDoGrupo}>
          <Lock size={16} aria-hidden="true" /> Como esses dados são protegidos
        </h2>
        <div className={styles.textoDosDetalhes}>
          <ul>
            <li>
              Ficam criptografados, com uma chave que não sai deste aparelho.
            </li>
            <li>
              São apagados quando você sai da conta ou quando a sessão termina.
            </li>
            <li>
              Quem pega o celular desbloqueado com o app aberto consegue ver,
              como já acontece hoje.
            </li>
          </ul>
        </div>
      </section>

      {aviso && (
        <p className={styles.textoDosDetalhes} role="status">
          {aviso}
        </p>
      )}

      {confirmando ? (
        <div role="alert">
          <p className={formulario.erro}>
            Apagar a cópia guardada neste aparelho? Seus dados continuam na sua
            conta.
          </p>
          <div className={formulario.botoes}>
            <button
              type="button"
              className={formulario.botaoSecundario}
              onClick={() => setConfirmando(false)}
              disabled={apagando}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={formulario.botaoPerigo}
              onClick={() => void apagar()}
              disabled={apagando}
            >
              {apagando ? 'Apagando…' : 'Apagar mesmo'}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={formulario.botaoPerigo}
          onClick={() => setConfirmando(true)}
          disabled={copia.situacao !== 'guardada'}
        >
          Apagar dados deste aparelho
        </button>
      )}
      <p className={styles.textoDosDetalhes}>
        Seus dados continuam na sua conta. Lançamentos aguardando envio não são
        apagados.
      </p>
    </>
  )
}
