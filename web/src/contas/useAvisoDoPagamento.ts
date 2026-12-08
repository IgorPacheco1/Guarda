import { useCallback, useState } from 'react'
import { desfazerPagamento } from '../api/contas.ts'
import type { Vencimento } from '../api/tipos.ts'
import type { DadosDoAviso } from '../componentes/Aviso.tsx'
import { mensagemDoErro } from './conexao.ts'

/**
 * O aviso depois de pagar ou receber (#307), usado nas Contas e no Mês (#308): "Pago: Internet."
 * com "Desfazer", e "Pagamento desfeito." depois de desfazer. `aoMudar` atualiza o que a tela
 * mostra (a lista, o saldo...).
 */
export function useAvisoDoPagamento(aoMudar: () => void) {
  const [aviso, setAviso] = useState<DadosDoAviso | null>(null)
  const fecharAviso = useCallback(() => setAviso(null), [])

  /** "Desfazer" do aviso, logo depois de pagar: apaga o lançamento que acabou de ser criado. */
  async function desfazerLogoDepois(vencimento: Vencimento) {
    setAviso(null)
    try {
      await desfazerPagamento(vencimento.contaId, vencimento.vencimento)
      setAviso({ mensagem: 'Pagamento desfeito.' })
    } catch (erro) {
      setAviso({ mensagem: mensagemDoErro(erro) })
    }
    aoMudar()
  }

  function pagou(vencimento: Vencimento) {
    const receita = vencimento.categoria.tipo === 'RECEITA'
    setAviso({
      mensagem: `${receita ? 'Recebido' : 'Pago'}: ${vencimento.descricao}.`,
      acao: {
        rotulo: 'Desfazer',
        aoClicar: () => void desfazerLogoDepois(vencimento),
      },
    })
    aoMudar()
  }

  function desfez() {
    setAviso({ mensagem: 'Pagamento desfeito.' })
    aoMudar()
  }

  return { aviso, fecharAviso, pagou, desfez }
}
