import { CreditCard, Download, FileSpreadsheet, Info, Tags } from 'lucide-react'
import { useState } from 'react'
import { ErroDaApi } from '../api/cliente.ts'
import { baixarMeusDados } from '../api/exportacao.ts'
import { salvarNoAparelho } from '../arquivos/salvarNoAparelho.ts'
import formulario from '../componentes/Formulario.module.css'
import { mensagemDeFalha } from '../sessao/mensagens.ts'
import styles from './Conta.module.css'
import { LinhaDaConta } from './LinhaDaConta.tsx'

/** Nome usado se o servidor não mandar um (não deve acontecer). */
const NOME_PADRAO = 'guarda-dados.zip'

type Estado =
  | { etapa: 'parado' }
  | { etapa: 'preparando' }
  | { etapa: 'pronto'; nome: string }
  | { etapa: 'falha'; mensagem: string }

/**
 * Exportar todos os dados (#269, ADR-0036): o que vem no `.zip` e o botão de baixar. O arquivo é
 * montado pelo servidor na hora; o app só baixa e entrega para a pessoa salvar.
 */
export function ExportarDados() {
  const [estado, setEstado] = useState<Estado>({ etapa: 'parado' })

  async function baixar() {
    setEstado({ etapa: 'preparando' })
    try {
      const arquivo = await baixarMeusDados()
      const nome = arquivo.nome ?? NOME_PADRAO
      salvarNoAparelho(arquivo.conteudo, nome)
      setEstado({ etapa: 'pronto', nome })
    } catch (erro) {
      setEstado({ etapa: 'falha', mensagem: mensagemDaExportacao(erro) })
    }
  }

  return (
    <div className={styles.conta}>
      <p className={styles.texto}>
        Uma cópia de tudo o que você guardou no Guardá, para abrir no Excel, no
        Google Planilhas ou levar para outro app.
      </p>

      <section className={styles.grupo} aria-labelledby="secao-arquivo">
        <h2 id="secao-arquivo" className={styles.tituloDoGrupo}>
          O que vem no arquivo
        </h2>
        <div className={styles.lista}>
          <LinhaDaConta
            icone={FileSpreadsheet}
            cor="anil"
            titulo="transacoes.csv"
            subtitulo="Todos os lançamentos: data, tipo, categoria, valor, descrição e, no cartão, a parcela e a fatura"
          />
          <LinhaDaConta
            icone={Tags}
            cor="anil"
            titulo="categorias.csv"
            subtitulo="Suas categorias, com ícone e cor"
          />
          <LinhaDaConta
            icone={CreditCard}
            cor="anil"
            titulo="cartoes.csv e faturas_pagas.csv"
            subtitulo="Seus cartões e as faturas marcadas como pagas"
          />
          <LinhaDaConta
            icone={Info}
            cor="anil"
            titulo="LEIAME.txt"
            subtitulo="O que significa cada coluna"
          />
        </div>
      </section>

      <p className={styles.texto}>
        O arquivo é criado na hora e não fica guardado no servidor. Ele tem os
        seus dados financeiros: guarde em um lugar seguro.
      </p>

      {estado.etapa === 'falha' && (
        <p className={formulario.erro} role="alert">
          {estado.mensagem}
        </p>
      )}
      {estado.etapa === 'pronto' && (
        <p className={styles.sucesso} role="status">
          Pronto: {estado.nome} foi baixado.
        </p>
      )}

      <div className={formulario.botoes}>
        <button
          type="button"
          className={`${formulario.botaoPrincipal} ${formulario.botaoLargo} ${styles.botaoComIcone}`}
          disabled={estado.etapa === 'preparando'}
          onClick={() => void baixar()}
        >
          <Download size={20} aria-hidden="true" />
          {textoDoBotao(estado)}
        </button>
      </div>
      <p className={styles.legendaDaExportacao}>
        Direito de portabilidade da LGPD
      </p>
    </div>
  )
}

function textoDoBotao(estado: Estado): string {
  if (estado.etapa === 'preparando') return 'Preparando…'
  if (estado.etapa === 'falha') return 'Tentar de novo'
  return 'Baixar meus dados (.zip)'
}

/** Sem conexão, diz que a exportação precisa de internet; o resto vem do servidor. */
function mensagemDaExportacao(erro: unknown): string {
  if (erro instanceof ErroDaApi && erro.status === 0) {
    return 'Sem conexão. A exportação precisa de internet: confira a conexão e tente de novo.'
  }
  return mensagemDeFalha(erro)
}
