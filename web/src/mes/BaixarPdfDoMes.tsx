import { FileDown } from 'lucide-react'
import { useCallback, useState } from 'react'
import { ErroDaApi } from '../api/cliente.ts'
import { baixarPdfDoMes } from '../api/relatorios.ts'
import { salvarNoAparelho } from '../arquivos/salvarNoAparelho.ts'
import { Aviso, type DadosDoAviso } from '../componentes/Aviso.tsx'
import { formatarMes, type Mes } from '../formatacao/datas.ts'
import { mensagemDeFalha } from '../sessao/mensagens.ts'
import styles from './Mes.module.css'

/**
 * O botão do PDF no cabeçalho do Mês (#271, ADR-0037): baixa o PDF do mês aberto, montado pelo
 * servidor. O resultado aparece num aviso; se falhar, o aviso oferece "Tentar de novo".
 */
export function BaixarPdfDoMes({ mes }: { mes: Mes }) {
  const [baixando, setBaixando] = useState(false)
  const [aviso, setAviso] = useState<DadosDoAviso | null>(null)
  const fecharAviso = useCallback(() => setAviso(null), [])
  const nomeDoMes = formatarMes(mes).toLowerCase()

  async function baixar() {
    setBaixando(true)
    setAviso(null)
    try {
      const arquivo = await baixarPdfDoMes(mes)
      salvarNoAparelho(arquivo.conteudo, arquivo.nome ?? `guarda-${mes}.pdf`)
      setAviso({ mensagem: `PDF de ${nomeDoMes} baixado.` })
    } catch (erro) {
      setAviso({
        mensagem: mensagemDoPdf(erro),
        acao: { rotulo: 'Tentar de novo', aoClicar: () => void baixar() },
      })
    } finally {
      setBaixando(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className={styles.seta}
        aria-label={`Baixar o PDF de ${nomeDoMes}`}
        disabled={baixando}
        aria-busy={baixando}
        onClick={() => void baixar()}
      >
        <FileDown size={22} aria-hidden="true" />
      </button>
      {aviso && <Aviso {...aviso} aoFechar={fecharAviso} />}
    </>
  )
}

/** Sem conexão, diz que o PDF precisa de internet; o resto vem do servidor. */
function mensagemDoPdf(erro: unknown): string {
  if (erro instanceof ErroDaApi && erro.status === 0) {
    return 'Sem conexão. O PDF precisa de internet.'
  }
  return mensagemDeFalha(erro)
}
