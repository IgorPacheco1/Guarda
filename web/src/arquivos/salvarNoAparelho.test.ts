import { afterEach, describe, expect, it, vi } from 'vitest'
import { salvarNoAparelho } from './salvarNoAparelho.ts'

describe('salvarNoAparelho (#269)', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('clica num link de download com o nome e libera a memória depois', () => {
    vi.useFakeTimers()
    // O jsdom não tem createObjectURL: o teste põe um no lugar.
    URL.createObjectURL = vi.fn(() => 'blob:arquivo')
    URL.revokeObjectURL = vi.fn()
    const cliques: HTMLAnchorElement[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      cliques.push(this)
    })
    const arquivo = new Blob(['x'])

    salvarNoAparelho(arquivo, 'dados.zip')

    expect(URL.createObjectURL).toHaveBeenCalledWith(arquivo)
    expect(cliques).toHaveLength(1)
    expect(cliques[0].download).toBe('dados.zip')
    expect(cliques[0].href).toBe('blob:arquivo')
    expect(document.querySelector('a[download]')).toBeNull()
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1000)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:arquivo')
  })
})
