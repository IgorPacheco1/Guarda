import { waitFor } from '@testing-library/react'
import { expect } from 'vitest'

/**
 * Espera o foco chegar no elemento. Use sempre esta função para conferir foco (o teste
 * `padroes.test.ts` recusa `toHaveFocus` direto nos testes).
 *
 * Por quê: quem move o foco é um `useEffect` (abrir uma folha, devolver o foco ao fechar, a tela
 * de conclusão...). Quando a mudança vem de uma resposta da API, o React desenha a tela primeiro e
 * roda o efeito um pouco depois. Numa máquina rápida isso não aparece; no CI, mais lento, o teste
 * conferia o foco nesse intervalo e falhava às vezes (#269, #278). Esperar deixa o teste estável
 * sem esconder um erro de verdade: se o foco nunca chegar, ele falha do mesmo jeito.
 *
 * Passe uma função quando o elemento puder ser trocado por outro ao redesenhar a tela.
 */
export async function esperarFoco(
  elemento: Element | (() => Element),
): Promise<void> {
  await waitFor(() =>
    expect(
      typeof elemento === 'function' ? elemento() : elemento,
    ).toHaveFocus(),
  )
}
