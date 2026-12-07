import { CreditCard, FileText, ShieldCheck, Table, Upload } from 'lucide-react'
import { useId, useState, type ChangeEvent } from 'react'
import { fazerPrevia } from '../api/importacao.ts'
import type { PreviaDaImportacao } from '../api/tipos.ts'
import formulario from '../componentes/Formulario.module.css'
import conta from '../conta/Conta.module.css'
import { LinhaDaConta } from '../conta/LinhaDaConta.tsx'
import styles from './Importacao.module.css'
import {
  ehCsvNaoReconhecido,
  mensagemDaImportacao,
  problemaNoArquivo,
} from './mensagens.ts'

type Props = {
  aoLer: (arquivo: File, previa: PreviaDaImportacao) => void
  aoPedirColunas: (arquivo: File, primeirasLinhas: string[][]) => void
}

/**
 * Passo 1 da importação (#277): escolher o extrato. Ao escolher, o arquivo já vai para a prévia;
 * um CSV que o servidor não reconhece leva para "Indicar as colunas".
 */
export function EscolherArquivo({ aoLer, aoPedirColunas }: Props) {
  const id = useId()
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState<string>()

  async function aoEscolher(evento: ChangeEvent<HTMLInputElement>) {
    const campo = evento.currentTarget
    const arquivo = campo.files?.[0]
    // Limpa o campo: escolher o mesmo arquivo de novo (depois de um erro) também avisa.
    campo.value = ''
    if (!arquivo) return
    const problema = problemaNoArquivo(arquivo)
    setErro(problema)
    if (problema) return

    setLendo(true)
    try {
      aoLer(arquivo, await fazerPrevia(arquivo))
    } catch (falha) {
      if (ehCsvNaoReconhecido(falha)) {
        aoPedirColunas(arquivo, falha.primeirasLinhas)
        return
      }
      setErro(mensagemDaImportacao(falha))
    } finally {
      setLendo(false)
    }
  }

  return (
    <div className={conta.conta}>
      <p className={conta.texto}>
        Baixe o extrato no app ou no site do seu banco e escolha o arquivo aqui.
        Você revisa tudo antes de salvar.
      </p>

      {/* O campo do arquivo fica escondido; a área toda é o rótulo dele, e o foco do teclado
          aparece nela. Sem "accept": alguns celulares não reconhecem o .ofx e escondem o
          arquivo; o servidor confere o tipo pelo conteúdo. */}
      <label
        htmlFor={id}
        className={styles.zona}
        data-lendo={lendo || undefined}
      >
        <span className={styles.iconeDaZona} aria-hidden="true">
          <Upload size={26} />
        </span>
        <span className={styles.tituloDaZona}>
          {lendo ? 'Lendo o extrato…' : 'Escolher arquivo'}
        </span>
        <span className={styles.legendaDaZona}>.ofx ou .csv, até 2 MB</span>
        <input
          id={id}
          type="file"
          className={conta.somenteParaLeitor}
          disabled={lendo}
          onChange={(evento) => void aoEscolher(evento)}
        />
      </label>

      {lendo && (
        <p className={conta.somenteParaLeitor} role="status">
          Lendo o extrato…
        </p>
      )}
      {erro && (
        <p className={formulario.erro} role="alert">
          {erro}
        </p>
      )}

      <section className={conta.grupo} aria-labelledby={`${id}-aceitos`}>
        <h2 id={`${id}-aceitos`} className={conta.tituloDoGrupo}>
          Arquivos aceitos
        </h2>
        <div className={conta.lista}>
          <LinhaDaConta
            icone={FileText}
            cor="turquesa"
            titulo="OFX"
            subtitulo="O formato que a maioria dos bancos oferece"
          />
          <LinhaDaConta
            icone={CreditCard}
            cor="turquesa"
            titulo="CSV do Nubank"
            subtitulo="Da conta e da fatura do cartão"
          />
          <LinhaDaConta
            icone={Table}
            cor="turquesa"
            titulo="CSV de outro banco"
            subtitulo="Você indica as colunas de data, descrição e valor"
          />
        </div>
      </section>

      <details className={styles.detalhes}>
        <summary className={styles.resumoDosDetalhes}>
          Como baixar o extrato do Nubank
        </summary>
        <ol className={styles.passos}>
          <li>No app do Nubank, abra a conta ou a fatura do cartão.</li>
          <li>Toque em pedir ou exportar o extrato e escolha o período.</li>
          <li>Escolha o formato OFX ou CSV. O arquivo chega no seu e-mail.</li>
        </ol>
      </details>

      <p className={styles.nota}>
        <ShieldCheck size={18} aria-hidden="true" />
        <span>
          Não pedimos a senha do banco. O arquivo é lido e descartado: só os
          lançamentos que você confirmar ficam salvos.
        </span>
      </p>
    </div>
  )
}
