import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BANCOS } from '../importacao/bancos.ts'
import { renderizarApp } from '../testes/renderizar.tsx'

/** O bloco de um banco, que abre e fecha pelo nome. */
function bloco(nome: string): HTMLElement {
  return screen.getByText(nome).closest('details')!
}

describe('Como baixar o extrato do seu banco (#401)', () => {
  it('abre pelo link de Importar extrato, e "Já tenho o arquivo" volta para lá', async () => {
    const { usuario, roteador } = renderizarApp('/conta/importar')

    await usuario.click(
      screen.getByRole('link', { name: 'Como baixar o extrato do seu banco' }),
    )
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Como baixar o extrato do seu banco',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText(/nunca pede a\s+senha dele/)).toBeInTheDocument()
    expect(screen.getByText(/PDF não serve/)).toBeInTheDocument()

    await usuario.click(
      screen.getByRole('link', { name: 'Já tenho o arquivo' }),
    )
    expect(roteador.state.location.pathname).toBe('/conta/importar')
  })

  it('o banco com ajuda oficial mostra os passos, o link da fonte e a data', () => {
    renderizarApp('/conta/importar/como-baixar')

    const inter = within(bloco('Inter'))
    expect(inter.getByText('No app')).toBeInTheDocument()
    expect(
      inter.getByText('Clique em Exportar e escolha OFX.'),
    ).toBeInTheDocument()
    expect(inter.getByText('Conferido em 30/12/2026')).toBeInTheDocument()
    expect(inter.getByText(/^Ajuda do Inter/)).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/ajuda\.inter\.co\//),
    )
  })

  it('sem ajuda oficial, diz isso e mostra os passos gerais, sem inventar um caminho', () => {
    renderizarApp('/conta/importar/como-baixar')

    for (const nome of ['Banco do Brasil', 'Caixa', 'Bradesco', 'Santander']) {
      const banco = within(bloco(nome))
      expect(banco.getByText(/Não achamos o passo a passo/)).toBeInTheDocument()
      expect(banco.getByText(/^Escolha OFX/)).toBeInTheDocument()
      expect(banco.queryByText(/Conferido em/)).toBeNull()
    }
    expect(
      within(bloco('Outro banco')).getByText(/só tiver CSV/),
    ).toBeInTheDocument()
  })

  it('nenhum banco tem passo a passo sem a página oficial de onde ele saiu', () => {
    const SITES_OFICIAIS = [
      'nubank.com.br',
      'ajuda.inter.co',
      'www.itau.com.br',
    ]
    for (const { nome, caminhos, fonte } of BANCOS) {
      if (caminhos.length === 0) continue
      expect(fonte, nome).toBeDefined()
      expect(SITES_OFICIAIS, nome).toContain(new URL(fonte!).hostname)
    }
  })
})
