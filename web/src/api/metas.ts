import { requisicao } from './cliente.ts'
import type { Guardado, Meta, MetaEnviada, MovimentoDaMeta } from './tipos.ts'

/** Metas de economia (#443, ADR-0047). Guardar não é gasto: nada aqui muda o saldo. */

const endereco = (id: string) => `/metas/${encodeURIComponent(id)}`

/** Todas as metas, com as arquivadas no fim. */
export function listarMetas(): Promise<Meta[]> {
  return requisicao('GET', '/metas')
}

export function buscarMeta(id: string): Promise<Meta> {
  return requisicao('GET', endereco(id))
}

export function criarMeta(meta: MetaEnviada): Promise<Meta> {
  return requisicao('POST', '/metas', { corpo: meta })
}

/** Substitui todos os campos: sem `prazo`, a meta fica sem prazo. O que foi guardado não muda. */
export function atualizarMeta(id: string, meta: MetaEnviada): Promise<Meta> {
  return requisicao('PUT', endereco(id), { corpo: meta })
}

/** Tira a meta da lista, ou traz de volta. Os movimentos continuam. */
export function arquivarMeta(id: string, arquivada: boolean): Promise<Meta> {
  return requisicao('PUT', `${endereco(id)}/arquivada`, {
    corpo: { arquivada },
  })
}

/** Apaga a meta e os movimentos dela. */
export function excluirMeta(id: string): Promise<void> {
  return requisicao('DELETE', endereco(id))
}

/** Cada vez que a pessoa guardou ou retirou, do mais recente para o mais antigo. */
export function listarMovimentos(id: string): Promise<MovimentoDaMeta[]> {
  return requisicao('GET', `${endereco(id)}/movimentos`)
}

/**
 * Anota que a pessoa guardou ou retirou, e devolve a meta já com o total novo. Reenviar com o mesmo `id` não
 * anota duas vezes.
 */
export function movimentarMeta(
  id: string,
  movimento: MovimentoDaMeta,
): Promise<Meta> {
  return requisicao('POST', `${endereco(id)}/movimentos`, { corpo: movimento })
}

export function desfazerMovimento(
  id: string,
  movimentoId: string,
): Promise<void> {
  return requisicao(
    'DELETE',
    `${endereco(id)}/movimentos/${encodeURIComponent(movimentoId)}`,
  )
}

/** O que entrou nas metas menos o que saiu, somando todas. Não faz parte do saldo. */
export function buscarGuardado(periodo: {
  de: string
  ate: string
}): Promise<Guardado> {
  return requisicao('GET', `/metas/guardado?${new URLSearchParams(periodo)}`)
}
