/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Lidos do disco, como no movimento.test.ts: o manifesto é montado pelo vite.config.ts no build.
const WEB = join(__dirname, '..', '..')
const CONFIGURACAO = readFileSync(join(WEB, 'vite.config.ts'), 'utf-8')

/** Largura e altura de um PNG, lidas do cabeçalho (IHDR). */
function tamanhoDoPng(caminho: string): [number, number] {
  const bytes = readFileSync(caminho)
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}

describe('atalhos no ícone do app (#311)', () => {
  it('o manifesto tem os três atalhos, com os endereços certos', () => {
    expect(CONFIGURACAO).toContain(
      "atalho('Lançar despesa', 'Despesa', '/?tipo=despesa', 'despesa')",
    )
    expect(CONFIGURACAO).toContain(
      "atalho('Lançar receita', 'Receita', '/?tipo=receita', 'receita')",
    )
    expect(CONFIGURACAO).toContain(
      "atalho('Contas', 'Contas', '/contas', 'contas')",
    )
  })

  it.each(['despesa', 'receita', 'contas'])(
    'o atalho "%s" tem os ícones de 96 e 192 pixels',
    (nome) => {
      for (const tamanho of [96, 192]) {
        expect(
          tamanhoDoPng(
            join(WEB, 'public', `atalho-${nome}-${tamanho}x${tamanho}.png`),
          ),
        ).toEqual([tamanho, tamanho])
      }
    },
  )
})
