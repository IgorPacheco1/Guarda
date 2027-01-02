import { useCallback, useRef, useState } from 'react'
import { buscarMeta, desfazerMovimento, movimentarMeta } from '../api/metas.ts'
import type { Meta, MovimentoDaMeta } from '../api/tipos.ts'
import type { DadosDoAviso } from '../componentes/Aviso.tsx'
import { hoje } from '../formatacao/datas.ts'
import { formatarMoeda } from '../formatacao/moeda.ts'
import { gerarId } from '../lancamento/id.ts'
import { useValoresVisiveis } from '../mes/valoresVisiveis.ts'
import { mensagemDoErro } from './mensagemDoErro.ts'

/**
 * Guardar, retirar e desfazer numa meta (#445). `aoMudar` recebe a meta com o total novo.
 */
export function useMovimentar(meta: Meta, aoMudar: (meta: Meta) => void) {
  const { visiveis } = useValoresVisiveis()
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState<DadosDoAviso | null>(null)
  const [versao, setVersao] = useState(0)
  const [feitos, setFeitos] = useState<{ id: string; chegou: boolean }[]>([])
  // Se o envio num toque falhar, tentar de novo reenvia o mesmo movimento: se ele tinha chegado e só a
  // resposta se perdeu, não é anotado duas vezes.
  const semResposta = useRef<MovimentoDaMeta | null>(null)

  /** Anota o movimento. Se falhar, o erro segue para quem chamou, para aparecer no lugar certo. */
  async function anotar(movimento: MovimentoDaMeta) {
    setEnviando(true)
    try {
      const nova = await movimentarMeta(meta.id, movimento)
      const chegou = !meta.alcancada && nova.alcancada
      setFeitos((antes) => [...antes, { id: movimento.id, chegou }])
      setVersao((n) => n + 1)
      const verbo = movimento.tipo === 'GUARDAR' ? 'guardou' : 'retirou'
      // Ao chegar no valor, quem confirma é o cartão de meta alcançada, que também tem "Desfazer".
      setAviso(
        chegou
          ? null
          : {
              mensagem: visiveis
                ? `Você ${verbo} ${formatarMoeda(movimento.valor)}.`
                : `Você ${verbo} dinheiro.`,
              acao: {
                rotulo: 'Desfazer',
                aoClicar: () => void desfazer(movimento.id),
              },
            },
      )
      aoMudar(nova)
    } finally {
      setEnviando(false)
    }
  }

  async function guardarNumToque(valor: number) {
    const data = hoje()
    const anterior = semResposta.current
    const movimento =
      anterior?.valor === valor && anterior.data === data
        ? anterior
        : { id: gerarId(), tipo: 'GUARDAR' as const, valor, data }
    semResposta.current = movimento
    try {
      await anotar(movimento)
      semResposta.current = null
    } catch (erro) {
      setAviso({ mensagem: mensagemDoErro(erro) })
    }
  }

  async function desfazer(id: string) {
    setEnviando(true)
    setAviso(null)
    try {
      await desfazerMovimento(meta.id, id)
      setFeitos((antes) => antes.filter((feito) => feito.id !== id))
      setVersao((n) => n + 1)
      aoMudar(await buscarMeta(meta.id))
      setAviso({ mensagem: 'Desfeito.' })
    } catch (erro) {
      setAviso({ mensagem: mensagemDoErro(erro) })
    } finally {
      setEnviando(false)
    }
  }

  const ultimo = feitos.at(-1)
  return {
    enviando,
    aviso,
    fecharAviso: useCallback(() => setAviso(null), []),
    versao,
    desfaziveis: feitos.map(({ id }) => id),
    /** O último movimento desta visita fez a meta chegar no valor. */
    chegou: meta.alcancada && ultimo?.chegou === true,
    anotar,
    guardarNumToque,
    desfazer,
    desfazerOUltimo: () => {
      if (ultimo) void desfazer(ultimo.id)
    },
  }
}
