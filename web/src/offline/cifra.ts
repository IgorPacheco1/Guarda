import type { ParteCifrada } from '../fila/banco.ts'

/**
 * A criptografia da cópia para usar sem internet (#334, ADR-0041): AES-GCM de 256 bits pelo
 * WebCrypto, a criptografia que o próprio navegador oferece (sem dependência).
 *
 * - A chave é criada **não exportável** (`extractable: false`): o app pode usar a chave para
 *   cifrar e decifrar, mas nem o código do app consegue ler o valor dela. O IndexedDB guarda o
 *   objeto da chave do mesmo jeito.
 * - Cada parte é cifrada com um `iv` novo e aleatório de 12 bytes. No AES-GCM, repetir o `iv` com
 *   a mesma chave quebra a segurança; sortear a cada vez evita isso.
 * - O AES-GCM também confere se os bytes foram mexidos: decifrar dado corrompido dá erro, e não
 *   lixo.
 */

const ALGORITMO = 'AES-GCM'
const TAMANHO_DO_IV = 12

export function criarChave(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: ALGORITMO, length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
}

/** Cifra `valor` (passado para JSON) numa parte com o `id` dado. */
export async function cifrar(
  chave: CryptoKey,
  id: string,
  valor: unknown,
): Promise<ParteCifrada> {
  const iv = crypto.getRandomValues(new Uint8Array(TAMANHO_DO_IV))
  const texto = new TextEncoder().encode(JSON.stringify(valor))
  const dados = await crypto.subtle.encrypt(
    { name: ALGORITMO, iv },
    chave,
    texto,
  )
  return { id, iv, dados }
}

/** Decifra uma parte. Falha (rejeita) se a chave não for a mesma ou se os bytes foram mexidos. */
export async function decifrar<T>(
  chave: CryptoKey,
  parte: ParteCifrada,
): Promise<T> {
  const texto = await crypto.subtle.decrypt(
    { name: ALGORITMO, iv: parte.iv },
    chave,
    parte.dados,
  )
  return JSON.parse(new TextDecoder().decode(texto)) as T
}
