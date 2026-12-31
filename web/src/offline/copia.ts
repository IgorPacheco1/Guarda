import type {
  Cartao,
  Categoria,
  Conta,
  CopiaOffline,
  Fatura,
  Transacao,
  Vencimento,
} from '../api/tipos.ts'
import {
  apagarCopiaDoAparelho,
  lerChaveDaCopia,
  lerInfoDaCopia,
  lerParteDaCopia,
  trocarCopia,
  type InfoDaCopia,
} from '../fila/banco.ts'
import { cifrar, criarChave, decifrar } from './cifra.ts'

/**
 * A cópia dos últimos 12 meses no aparelho, criptografada (#334, ADR-0041).
 *
 * É guardada **em partes**, para uma tela decifrar só o que mostra:
 * - uma parte por mês de lançamentos (`mes:2026-12`), também para os meses sem lançamento;
 * - uma parte com as categorias, as contas e os vencimentos (`contas`);
 * - uma parte com os cartões e as faturas (`cartoes`, #411); uma cópia feita antes dela não tem essa parte, e
 *   os cartões só aparecem sem internet depois da próxima atualização;
 * - o registro `info` (o período e quando a cópia foi gerada), sem criptografia, porque não tem
 *   dado financeiro.
 *
 * Cada `guardarCopia` cria uma chave nova e troca tudo de uma vez. Se decifrar falhar (dado
 * corrompido ou chave apagada), a cópia é apagada e quem leu recebe `undefined`, como se não
 * houvesse cópia: o app segue indo à API.
 */

export type { InfoDaCopia }

const ouvintesDaCopia = new Set<() => void>()

/** Avisa quem mostra a cópia (a tela Dados neste aparelho) que ela mudou ou foi apagada. */
export function aoMudarACopia(ouvinte: () => void): () => void {
  ouvintesDaCopia.add(ouvinte)
  return () => ouvintesDaCopia.delete(ouvinte)
}

function avisarQueMudou(): void {
  for (const ouvinte of ouvintesDaCopia) ouvinte()
}

/** O que a tela Contas e o cartão do Mês usam sem internet. */
export type ContasDaCopia = {
  categorias: Categoria[]
  contas: Conta[]
  vencimentos: Vencimento[]
}

/** O que as telas de cartão usam sem internet (#411). */
export type CartoesDaCopia = {
  cartoes: Cartao[]
  faturas: Fatura[]
}

const PARTE_DAS_CONTAS = 'contas'
const PARTE_DOS_CARTOES = 'cartoes'

function parteDoMes(mes: string): string {
  return `mes:${mes}`
}

/** Os meses de `de` até `ate`, no formato "2026-01". */
export function mesesEntre(de: string, ate: string): string[] {
  const meses: string[] = []
  let ano = Number(de.slice(0, 4))
  let mes = Number(de.slice(5, 7))
  const fim = ate.slice(0, 7)
  for (;;) {
    const atual = `${ano}-${String(mes).padStart(2, '0')}`
    meses.push(atual)
    if (atual >= fim) return meses
    mes += 1
    if (mes > 12) {
      mes = 1
      ano += 1
    }
  }
}

/** Troca a cópia do aparelho pela que veio agora da API, com uma chave nova. */
export async function guardarCopia(copia: CopiaOffline): Promise<void> {
  const meses = mesesEntre(copia.de, copia.ate)
  const porMes = new Map<string, Transacao[]>(meses.map((mes) => [mes, []]))
  for (const transacao of copia.transacoes) {
    porMes.get(transacao.data.slice(0, 7))?.push(transacao)
  }

  const chave = await criarChave()
  // Cifra tudo antes de abrir a transação do IndexedDB, que não espera a criptografia.
  const partes = await Promise.all([
    ...meses.map((mes) => cifrar(chave, parteDoMes(mes), porMes.get(mes))),
    cifrar(chave, PARTE_DAS_CONTAS, {
      categorias: copia.categorias,
      contas: copia.contas,
      vencimentos: copia.vencimentos,
    } satisfies ContasDaCopia),
    cifrar(chave, PARTE_DOS_CARTOES, {
      // Uma API de antes da #411, no meio de uma atualização do servidor, não manda os dois.
      cartoes: copia.cartoes ?? [],
      faturas: copia.faturas ?? [],
    } satisfies CartoesDaCopia),
  ])
  await trocarCopia(
    chave,
    {
      geradaEm: copia.geradaEm,
      de: copia.de,
      ate: copia.ate,
      vencimentosAte: copia.vencimentosAte,
      meses,
    },
    partes,
  )
  avisarQueMudou()
}

/** O que a cópia cobre e quando foi gerada, ou `undefined` se não há cópia. */
export function lerInfo(): Promise<InfoDaCopia | undefined> {
  return lerInfoDaCopia()
}

/**
 * Os lançamentos de um mês ("2026-12") guardados no aparelho. `undefined` quando o mês não está
 * na cópia (ou não há cópia); um mês guardado sem lançamentos dá lista vazia.
 */
export async function lerMes(mes: string): Promise<Transacao[] | undefined> {
  return lerParte<Transacao[]>(parteDoMes(mes))
}

/** Todos os lançamentos guardados, do mais antigo ao mais recente (para a Busca). */
export async function lerTodasAsTransacoes(): Promise<Transacao[] | undefined> {
  const info = await lerInfoDaCopia()
  if (!info) return undefined
  const todas: Transacao[] = []
  for (const mes of info.meses) {
    const doMes = await lerMes(mes)
    if (!doMes) return undefined
    todas.push(...doMes)
  }
  return todas
}

/** As categorias, as contas e os vencimentos guardados. */
export function lerContas(): Promise<ContasDaCopia | undefined> {
  return lerParte<ContasDaCopia>(PARTE_DAS_CONTAS)
}

/** Os cartões e as faturas guardados. */
export function lerCartoes(): Promise<CartoesDaCopia | undefined> {
  return lerParte<CartoesDaCopia>(PARTE_DOS_CARTOES)
}

/** Apaga a cópia e a chave; a fila e a sessão ficam. */
export async function apagarCopia(): Promise<void> {
  await apagarCopiaDoAparelho()
  avisarQueMudou()
}

async function lerParte<T>(id: string): Promise<T | undefined> {
  const [chave, parte] = await Promise.all([
    lerChaveDaCopia(),
    lerParteDaCopia(id),
  ])
  if (!chave || !parte) return undefined
  try {
    return await decifrar<T>(chave, parte)
  } catch {
    // Corrompida ou de outra chave: não dá para confiar no resto. Apaga e segue sem cópia.
    await apagarCopia()
    return undefined
  }
}
