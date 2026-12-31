import { CHAVE_DA_APRESENTACAO } from '../apresentacao/edicoes.ts'
import { CHAVE_ESCONDER_VALORES } from './esconderValores.ts'
import { CHAVE_FORMA_DE_PAGAR } from './formaDePagar.ts'
import { CHAVE_OPCOES_DO_CALENDARIO } from './opcoesDoCalendario.ts'
import { aplicarTema, CHAVE_DO_TEMA } from './tema.ts'
import { CHAVE_VISAO_DAS_CONTAS } from './visaoDasContas.ts'

/**
 * Apaga as preferências do aparelho (#195) e volta o tema para o do sistema. Faz parte de "apagar
 * os dados do aparelho" (ADR-0027): ao sair, ao excluir a conta e quando outra pessoa entra.
 */
export function apagarPreferencias(): void {
  try {
    window.localStorage.removeItem(CHAVE_DO_TEMA)
    window.localStorage.removeItem(CHAVE_ESCONDER_VALORES)
    window.localStorage.removeItem(CHAVE_VISAO_DAS_CONTAS)
    window.localStorage.removeItem(CHAVE_OPCOES_DO_CALENDARIO)
    window.localStorage.removeItem(CHAVE_FORMA_DE_PAGAR)
    window.localStorage.removeItem(CHAVE_DA_APRESENTACAO)
  } catch {
    // Sem localStorage, não havia nada guardado.
  }
  aplicarTema('sistema')
}
