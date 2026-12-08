import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(import.meta.dirname, '..')

function arquivosDeTeste(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
    const caminho = join(pasta, item.name)
    if (item.isDirectory()) return arquivosDeTeste(caminho)
    return /\.test\.tsx?$/.test(item.name) ? [caminho] : []
  })
}

/**
 * Padrões que deixam os testes instáveis no CI. Este teste quebra na hora em que um deles volta,
 * em vez de o problema aparecer só de vez em quando, depois do push.
 */
describe('padrões dos testes', () => {
  it('o foco é conferido com esperarFoco, e não com toHaveFocus direto', () => {
    // O nome do matcher fica montado aqui para este arquivo não acusar a si mesmo.
    const proibido = ['toHave', 'Focus('].join('')
    const comProblema = arquivosDeTeste(SRC)
      .filter((arquivo) => readFileSync(arquivo, 'utf8').includes(proibido))
      .map((arquivo) => relative(SRC, arquivo))

    // Se falhar: troque o matcher de foco por `await esperarFoco(x)` (testes/foco.ts).
    expect(comProblema).toEqual([])
  })
})
