/**
 * Pedidos à API que ainda não terminaram, para um teste não "vazar" no seguinte.
 *
 * Por quê: um teste pode terminar com um pedido ainda a caminho (a tela pediu o gasto por dia,
 * mas o teste já conferiu o que queria). Sem esperar, esse pedido chegava ao servidor falso
 * depois que o teste seguinte já tinha combinado as respostas dele, e aparecia lá como se fosse
 * dele (o "2026-12" no gasto por dia de novembro, #278). Numa máquina rápida o pedido termina
 * antes; no CI, mais lento, às vezes não. Por isso, ao fim de cada teste, a configuração espera
 * os pedidos em andamento terminarem antes de desfazer as respostas combinadas.
 */

let emAndamento = 0
const aoTerminar = new Set<() => void>()

function terminou() {
  emAndamento--
  if (emAndamento === 0) aoTerminar.forEach((avisar) => avisar())
}

/** Troca o fetch por um que conta os pedidos em andamento. Devolve como desfazer. */
export function contarPedidos(): () => void {
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = (endereco, opcoes) => {
    emAndamento++
    return fetchOriginal(endereco, opcoes).finally(terminou)
  }
  return () => {
    globalThis.fetch = fetchOriginal
  }
}

/**
 * Espera os pedidos em andamento terminarem. Um pedido que nunca responde não trava a suíte:
 * depois de `limiteMs` o teste segue.
 */
export function esperarPedidosTerminarem(limiteMs = 2000): Promise<void> {
  if (emAndamento === 0) return Promise.resolve()
  return new Promise((resolver) => {
    const pronto = () => {
      clearTimeout(limite)
      aoTerminar.delete(pronto)
      resolver()
    }
    const limite = setTimeout(pronto, limiteMs)
    aoTerminar.add(pronto)
  })
}
