import { ChevronLeft, ExternalLink, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CabecalhoPagina } from '../componentes/CabecalhoPagina.tsx'
import conta from '../conta/Conta.module.css'
import { formatarData } from '../formatacao/datas.ts'
import {
  BANCOS,
  CONFERIDO_EM,
  PASSOS_GERAIS,
  type Banco,
} from '../importacao/bancos.ts'
import styles from '../importacao/Importacao.module.css'

/**
 * "Como baixar o extrato do seu banco" (#401), aberta por um link em Importar extrato. Cada banco é
 * um bloco que abre e fecha; o `name` igual em todos faz o navegador deixar um aberto por vez.
 *
 * Os passos saem de `bancos.ts`, que só aceita o que está na ajuda oficial de cada banco.
 */
export function ComoBaixarExtratoPagina() {
  return (
    <>
      <Link to="/conta/importar" className={conta.voltar}>
        <ChevronLeft size={20} aria-hidden="true" />
        Voltar para Importar extrato
      </Link>
      <CabecalhoPagina titulo="Como baixar o extrato do seu banco" />

      <div className={conta.conta}>
        <p className={styles.nota}>
          <ShieldCheck size={18} aria-hidden="true" />
          <span>
            O arquivo sai do app ou do site do banco. O Guardá nunca pede a
            senha dele.
          </span>
        </p>

        <section className={styles.formato} aria-labelledby="titulo-do-formato">
          <h2 id="titulo-do-formato" className={styles.tituloDoFormato}>
            Escolha o formato OFX
          </h2>
          <p className={styles.textoDoFormato}>
            É o extrato que os programas de finanças entendem, e o Guardá lê de
            qualquer banco. Ele também pode aparecer como “Money” ou
            “gerenciador financeiro”. PDF não serve.
          </p>
        </section>

        <section className={conta.grupo} aria-labelledby="titulo-dos-bancos">
          <h2 id="titulo-dos-bancos" className={conta.tituloDoGrupo}>
            Qual é o seu banco?
          </h2>
          <div className={styles.bancos}>
            {BANCOS.map((banco) => (
              <Bloco key={banco.nome} titulo={banco.nome}>
                <PassosDoBanco banco={banco} />
              </Bloco>
            ))}
            <Bloco titulo="Outro banco">
              <Passos passos={PASSOS_GERAIS} />
              <p className={styles.textoDoFormato}>
                Se o banco só tiver CSV, também dá: o Guardá pergunta qual
                coluna é a data, a descrição e o valor.
              </p>
            </Bloco>
          </div>
        </section>

        <Link to="/conta/importar" className={styles.jaTenho}>
          Já tenho o arquivo
        </Link>
      </div>
    </>
  )
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details name="banco" className={styles.detalhes}>
      <summary className={styles.resumoDosDetalhes}>{titulo}</summary>
      <div className={styles.dentroDoBanco}>{children}</div>
    </details>
  )
}

function Passos({ passos }: { passos: string[] }) {
  return (
    <ol className={styles.passos}>
      {passos.map((passo) => (
        <li key={passo}>{passo}</li>
      ))}
    </ol>
  )
}

function PassosDoBanco({ banco }: { banco: Banco }) {
  if (banco.caminhos.length === 0) {
    return (
      <>
        <p className={styles.textoDoFormato}>
          Não achamos o passo a passo deste extrato na ajuda pública do banco,
          então estes são os passos que costumam ser iguais em todos:
        </p>
        <Passos passos={PASSOS_GERAIS} />
      </>
    )
  }
  return (
    <>
      {banco.caminhos.map(({ onde, passos }) => (
        <div key={onde}>
          <h3 className={styles.ondeBaixar}>{onde}</h3>
          <Passos passos={passos} />
        </div>
      ))}
      {banco.observacao && (
        <p className={styles.textoDoFormato}>{banco.observacao}</p>
      )}
      <p className={styles.fonte}>
        <a href={banco.fonte} target="_blank" rel="noreferrer">
          Ajuda do {banco.nome}
          <ExternalLink size={14} aria-hidden="true" />
          <span className={conta.somenteParaLeitor}> (abre em outra aba)</span>
        </a>
        <span>Conferido em {formatarData(CONFERIDO_EM)}</span>
      </p>
    </>
  )
}
