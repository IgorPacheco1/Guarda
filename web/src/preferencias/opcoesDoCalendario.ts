import type { OpcoesDoCalendario } from '../api/contas.ts'

/**
 * As opções de "Adicionar ao calendário" (#310), guardadas no aparelho para a próxima vez. Na
 * primeira vez: as duas listas de contas, o valor no título, a categoria e a parcela, e o nome
 * padrão.
 */
export const CHAVE_OPCOES_DO_CALENDARIO = 'guarda:calendario-das-contas'

export const NOME_PADRAO_DO_CALENDARIO = 'Guardá — Contas'
export const TAMANHO_MAXIMO_DO_NOME_DO_CALENDARIO = 60

export const OPCOES_PADRAO: OpcoesDoCalendario = {
  aPagar: true,
  aReceber: true,
  valorNoTitulo: true,
  detalhes: true,
  nome: NOME_PADRAO_DO_CALENDARIO,
}

export function lerOpcoesDoCalendario(): OpcoesDoCalendario {
  try {
    const guardadas: unknown = JSON.parse(
      window.localStorage.getItem(CHAVE_OPCOES_DO_CALENDARIO) ?? 'null',
    )
    if (typeof guardadas !== 'object' || guardadas === null) {
      return OPCOES_PADRAO
    }
    // Só o que tem o tipo certo vale: um valor estranho no armazenamento volta ao padrão.
    const lidas = guardadas as Record<string, unknown>
    const sim = (chave: keyof OpcoesDoCalendario) =>
      typeof lidas[chave] === 'boolean'
        ? (lidas[chave] as boolean)
        : (OPCOES_PADRAO[chave] as boolean)
    return {
      aPagar: sim('aPagar'),
      aReceber: sim('aReceber'),
      valorNoTitulo: sim('valorNoTitulo'),
      detalhes: sim('detalhes'),
      nome:
        typeof lidas.nome === 'string'
          ? lidas.nome.slice(0, TAMANHO_MAXIMO_DO_NOME_DO_CALENDARIO)
          : OPCOES_PADRAO.nome,
    }
  } catch {
    return OPCOES_PADRAO
  }
}

export function salvarOpcoesDoCalendario(opcoes: OpcoesDoCalendario): void {
  try {
    window.localStorage.setItem(
      CHAVE_OPCOES_DO_CALENDARIO,
      JSON.stringify(opcoes),
    )
  } catch {
    // Sem localStorage: as opções valem só até fechar o app.
  }
}
