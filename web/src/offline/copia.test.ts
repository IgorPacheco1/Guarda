import { openDB } from 'idb'
import { beforeEach, describe, expect, it } from 'vitest'
import type { CopiaOffline } from '../api/tipos.ts'
import {
  apagarBancoDosTestes,
  apagarDadosDoAparelho,
  guardarNaFila,
  lerChaveDaCopia,
  lerFila,
} from '../fila/banco.ts'
import {
  CATEGORIAS,
  MERCADO,
  conta,
  transacao,
  vencimento,
  cartao,
  fatura,
} from '../testes/dados.ts'
import {
  apagarCopia,
  guardarCopia,
  lerCartoes,
  lerContas,
  lerInfo,
  lerMes,
  lerTodasAsTransacoes,
  mesesEntre,
} from './copia.ts'

const DEZEMBRO = transacao({
  id: '00000000-0000-4000-8000-0000000000d1',
  data: '2026-12-08',
  valor: 212.4,
  descricao: 'Mercado Bom Preço',
})
const JANEIRO = transacao({
  id: '00000000-0000-4000-8000-0000000000d2',
  data: '2026-01-02',
  valor: 64.9,
  descricao: 'Padaria do bairro',
})

function copia(dados: Partial<CopiaOffline> = {}): CopiaOffline {
  return {
    geradaEm: '2026-12-10T16:50:00Z',
    de: '2026-01-01',
    ate: '2026-12-31',
    vencimentosAte: '2027-03-31',
    transacoes: [JANEIRO, DEZEMBRO],
    categorias: CATEGORIAS,
    contas: [conta()],
    vencimentos: [vencimento()],
    cartoes: [cartao()],
    faturas: [fatura()],
    ...dados,
  }
}

/** Tudo o que está gravado na store da cópia, como o navegador guarda (sem decifrar). */
async function registrosCrus(): Promise<unknown[]> {
  const db = await openDB('guarda')
  const registros = await db.getAll('copia')
  db.close()
  return registros
}

describe('cópia criptografada no aparelho (#334, ADR-0041)', () => {
  beforeEach(async () => {
    await apagarBancoDosTestes()
  })

  it('separa os meses de "de" até "ate", virando o ano', () => {
    expect(mesesEntre('2025-11-01', '2026-02-28')).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ])
    expect(mesesEntre('2026-01-01', '2026-12-31')).toHaveLength(12)
  })

  it('guarda e lê de volta cada mês, as contas e o período', async () => {
    await guardarCopia(copia())

    expect(await lerMes('2026-12')).toEqual([DEZEMBRO])
    expect(await lerMes('2026-01')).toEqual([JANEIRO])
    expect(await lerMes('2026-06')).toEqual([])
    expect(await lerContas()).toEqual({
      categorias: CATEGORIAS,
      contas: [conta()],
      vencimentos: [vencimento()],
    })
    expect(await lerCartoes()).toEqual({
      cartoes: [cartao()],
      faturas: [fatura()],
    })
    expect(await lerInfo()).toEqual({
      geradaEm: '2026-12-10T16:50:00Z',
      de: '2026-01-01',
      ate: '2026-12-31',
      vencimentosAte: '2027-03-31',
      meses: mesesEntre('2026-01-01', '2026-12-31'),
    })
  })

  it('mês fora do período guardado volta undefined, e não lista vazia', async () => {
    await guardarCopia(copia())

    expect(await lerMes('2025-12')).toBeUndefined()
    expect(await lerMes('2027-01')).toBeUndefined()
  })

  it('sem cópia, tudo volta undefined', async () => {
    expect(await lerInfo()).toBeUndefined()
    expect(await lerMes('2026-12')).toBeUndefined()
    expect(await lerContas()).toBeUndefined()
    expect(await lerTodasAsTransacoes()).toBeUndefined()
  })

  it('a Busca lê todos os lançamentos, do mais antigo ao mais recente', async () => {
    await guardarCopia(copia())

    expect(await lerTodasAsTransacoes()).toEqual([JANEIRO, DEZEMBRO])
  })

  it('nada de valores, descrições ou nomes fica em texto puro no aparelho', async () => {
    await guardarCopia(copia())

    const texto = (await registrosCrus())
      .map((registro) => {
        const { dados, ...resto } = registro as { dados?: ArrayBuffer }
        // Os bytes cifrados lidos como texto, mais o resto do registro em JSON.
        return (
          (dados ? new TextDecoder().decode(dados) : '') + JSON.stringify(resto)
        )
      })
      .join('\n')
    for (const segredo of [
      'Mercado Bom Preço',
      'Padaria do bairro',
      '212.4',
      'Internet',
      MERCADO.nome,
      MERCADO.id,
    ]) {
      expect(texto).not.toContain(segredo)
    }
  })

  it('cada parte tem um iv diferente', async () => {
    await guardarCopia(copia())

    const ivs = (await registrosCrus())
      .filter((registro) => 'iv' in (registro as object))
      .map((registro) => (registro as { iv: Uint8Array }).iv.join(','))
    expect(ivs.length).toBe(14) // 12 meses + as contas + os cartões
    expect(new Set(ivs).size).toBe(ivs.length)
  })

  it('a chave não é exportável', async () => {
    await guardarCopia(copia())

    const chave = await lerChaveDaCopia()
    expect(chave?.extractable).toBe(false)
    await expect(crypto.subtle.exportKey('raw', chave!)).rejects.toThrow()
  })

  it('guardar de novo troca a cópia e a chave', async () => {
    await guardarCopia(copia())
    const primeira = await lerChaveDaCopia()

    await guardarCopia(copia({ transacoes: [DEZEMBRO], de: '2026-12-01' }))

    expect(await lerChaveDaCopia()).not.toBe(primeira)
    expect(await lerMes('2026-01')).toBeUndefined()
    expect(await lerMes('2026-12')).toEqual([DEZEMBRO])
  })

  it('uma cópia de antes dos cartões (#411) continua valendo, sem eles', async () => {
    await guardarCopia(copia())
    const db = await openDB('guarda')
    await db.delete('copia', 'cartoes')
    db.close()

    expect(await lerCartoes()).toBeUndefined()
    expect(await lerMes('2026-12')).toEqual([DEZEMBRO])
  })

  it('dado corrompido apaga a cópia e volta undefined', async () => {
    await guardarCopia(copia())
    const db = await openDB('guarda')
    const parte = await db.get('copia', 'mes:2026-12')
    const bytes = new Uint8Array(parte.dados)
    bytes[0] = bytes[0] ^ 0xff
    await db.put('copia', { ...parte, dados: bytes.buffer })
    db.close()

    expect(await lerMes('2026-12')).toBeUndefined()
    expect(await lerInfo()).toBeUndefined()
    expect(await lerChaveDaCopia()).toBeUndefined()
  })

  it('apagar a cópia não mexe na fila de lançamentos', async () => {
    await guardarNaFila({
      id: 'a',
      valor: 10,
      data: '2026-12-10',
      categoriaId: MERCADO.id,
    })
    await guardarCopia(copia())

    await apagarCopia()

    expect(await lerInfo()).toBeUndefined()
    expect(await lerChaveDaCopia()).toBeUndefined()
    expect(await lerFila()).toHaveLength(1)
  })

  it('apagar os dados do aparelho (sair) leva a cópia e a chave junto', async () => {
    await guardarCopia(copia())

    await apagarDadosDoAparelho()

    expect(await lerInfo()).toBeUndefined()
    expect(await lerChaveDaCopia()).toBeUndefined()
  })

  it('o banco da versão 2 sobe para a 3 sem perder a fila', async () => {
    const antigo = await openDB('guarda', 2, {
      upgrade(db) {
        db.createObjectStore('fila', { keyPath: 'id' })
        db.createObjectStore('categorias', { keyPath: 'id' })
        db.createObjectStore('sessao', { keyPath: 'id' })
      },
    })
    await antigo.put('fila', {
      id: 'antigo',
      corpo: {
        id: 'antigo',
        valor: 5,
        data: '2026-11-01',
        categoriaId: MERCADO.id,
      },
      guardadoEm: 1,
      situacao: 'pendente',
    })
    antigo.close()

    await guardarCopia(copia())

    expect((await lerFila()).map((lancamento) => lancamento.id)).toEqual([
      'antigo',
    ])
    expect(await lerMes('2026-12')).toEqual([DEZEMBRO])
  })
})
