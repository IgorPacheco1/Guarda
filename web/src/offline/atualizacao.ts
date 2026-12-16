import { buscarCopiaOffline } from '../api/copia.ts'
import { lerVerSemInternet } from '../preferencias/verSemInternet.ts'
import { apagarCopia, guardarCopia, lerInfo } from './copia.ts'
import { marcarComInternet } from './estado.ts'

/**
 * **Quando** a cópia do aparelho é baixada de novo (#335, ADR-0041).
 *
 * - Ao abrir o app com a sessão confirmada pelo servidor e quando a conexão volta: na hora.
 * - Depois de lançar, editar, excluir, importar ou pagar: um pouco depois (`ATRASO_DEPOIS_DE_MUDAR_MS`),
 *   para várias mudanças seguidas virarem uma busca só.
 * - Nunca duas buscas em menos de `INTERVALO_MINIMO_MS`: a rota aceita 30 por hora por pessoa.
 *   Um pedido dentro do intervalo fica marcado para quando ele acabar.
 *
 * Nada é guardado com "Ver sem internet" desligado nem no modo demonstração. Um erro na busca
 * (sem internet, servidor fora, limite) só deixa a cópia antiga onde está; um 401 é tratado por
 * quem cuida da sessão, que apaga a cópia.
 */

export const INTERVALO_MINIMO_MS = 2 * 60_000
export const ATRASO_DEPOIS_DE_MUDAR_MS = 2_000

let ultimaBusca = Number.NEGATIVE_INFINITY
let agendada:
  { timer: ReturnType<typeof setTimeout>; quando: number } | undefined
let buscando = false
let pedidaDuranteABusca = false
/** Sobe a cada cancelamento: uma busca de antes de sair da conta não grava mais nada. */
let geracao = 0

function podeGuardar(): boolean {
  return import.meta.env.MODE !== 'demonstracao' && lerVerSemInternet()
}

/** Pede uma atualização da cópia, respeitando o intervalo mínimo. */
export function pedirAtualizacaoDaCopia({
  imediata = false,
}: { imediata?: boolean } = {}): void {
  if (!podeGuardar()) return
  if (buscando) {
    pedidaDuranteABusca = true
    return
  }
  const agora = Date.now()
  const quando = Math.max(
    ultimaBusca + INTERVALO_MINIMO_MS,
    imediata ? agora : agora + ATRASO_DEPOIS_DE_MUDAR_MS,
  )
  if (agendada) {
    if (agendada.quando <= quando) return
    clearTimeout(agendada.timer)
  }
  agendada = {
    quando,
    timer: setTimeout(
      () => {
        agendada = undefined
        void buscarEGuardar()
      },
      Math.max(0, quando - agora),
    ),
  }
}

async function buscarEGuardar(): Promise<void> {
  const minhaGeracao = geracao
  buscando = true
  ultimaBusca = Date.now()
  try {
    const copia = await buscarCopiaOffline()
    // Saiu da conta ou desligou "Ver sem internet" enquanto a busca corria: não grava.
    if (minhaGeracao !== geracao || !podeGuardar()) return
    await guardarCopia(copia)
  } catch {
    // Sem internet, servidor fora ou limite: fica a cópia que já havia.
  } finally {
    buscando = false
    if (pedidaDuranteABusca && minhaGeracao === geracao) {
      pedidaDuranteABusca = false
      pedirAtualizacaoDaCopia()
    }
  }
}

/** Esquece o que estava agendado e descarta uma busca no caminho (ao sair da conta, no 401). */
export function cancelarAtualizacaoDaCopia(): void {
  geracao += 1
  // A cópia vai embora (sair, 401): nenhuma tela deve continuar dizendo que mostra dados dela.
  marcarComInternet()
  if (agendada) clearTimeout(agendada.timer)
  agendada = undefined
  pedidaDuranteABusca = false
}

/**
 * A sessão acabou do lado do servidor (401): cancela as buscas e apaga a cópia. Devolve se havia
 * cópia, para a tela de entrar avisar que ela foi apagada.
 */
export async function apagarCopiaDaSessaoEncerrada(): Promise<boolean> {
  cancelarAtualizacaoDaCopia()
  try {
    const havia = (await lerInfo()) !== undefined
    await apagarCopia()
    return havia
  } catch {
    return false
  }
}

/** Só para os testes: volta tudo ao estado de quando o app abre. */
export function reiniciarAtualizacaoDosTestes(): void {
  cancelarAtualizacaoDaCopia()
  ultimaBusca = Number.NEGATIVE_INFINITY
  buscando = false
}
