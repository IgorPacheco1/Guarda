import { descartarTokenCsrf, ErroDaApi, requisicao } from './cliente.ts'
import type {
  Credenciais,
  ExclusaoDeConta,
  NovaSenha,
  NovoCadastro,
  TrocaDeSenha,
  Usuario,
} from './tipos.ts'

/**
 * Entrar, sair e a conta da pessoa (M5, ADR-0020 e ADR-0027). A sessão vive no servidor e vai e
 * volta num cookie que o navegador cuida sozinho; o app só guarda quem está logado (ver
 * src/sessao).
 */

/**
 * Quem está logado agora. Sem sessão, ErroDaApi com status 401; sem conexão, status 0. Usado
 * ao abrir o app para saber se a sessão ainda vale.
 */
export function buscarUsuarioAtual(tempoLimiteMs?: number): Promise<Usuario> {
  return requisicao('GET', '/eu', { tempoLimiteMs })
}

/**
 * Entra na conta. 401: e-mail ou senha incorretos (a mesma resposta nos dois casos); 429: muitas
 * tentativas, com o tempo de espera no `detalhe`; 403: ver `faltaConfirmarOEmail`.
 */
export async function entrar(credenciais: Credenciais): Promise<Usuario> {
  const usuario = await requisicao<Usuario>('POST', '/auth/entrar', {
    corpo: credenciais,
  })
  // O servidor troca o token CSRF ao entrar: o que estava guardado deixou de valer.
  descartarTokenCsrf()
  return usuario
}

/**
 * Cria a conta e manda o link de confirmação (#364, ADR-0043). Não entra: a pessoa precisa abrir o
 * link antes. A resposta é a mesma se o e-mail já tem conta; quem fica sabendo é o dono dele.
 */
export function cadastrar(dados: NovoCadastro, prova?: string): Promise<void> {
  return requisicao('POST', '/auth/cadastro', {
    corpo: dados,
    cabecalhos: comAProva(prova),
  })
}

/** O cabeçalho da proteção contra robôs (#366). Sem prova, a verificação está desligada. */
function comAProva(prova: string | undefined) {
  return prova === undefined ? undefined : { 'X-Turnstile-Token': prova }
}

/**
 * Confirma o e-mail com o token do link. Status do ErroDaApi quando não dá: 404, link inválido ou
 * trocado por outro; 409, já usado; 410, vencido.
 */
export function confirmarEmail(token: string): Promise<void> {
  return requisicao('POST', '/auth/confirmar-email', { corpo: { token } })
}

/** Pede outro link de confirmação. A resposta é a mesma tenha o e-mail conta ou não. */
export function reenviarConfirmacao(email: string): Promise<void> {
  return requisicao('POST', '/auth/reenviar-confirmacao', { corpo: { email } })
}

/** Pede o link do "esqueci a senha" (#365). A resposta é a mesma tenha o e-mail conta ou não. */
export function esqueciASenha(email: string, prova?: string): Promise<void> {
  return requisicao('POST', '/auth/esqueci-a-senha', {
    corpo: { email },
    cabecalhos: comAProva(prova),
  })
}

/**
 * Troca a senha com o token do link. Encerra todas as sessões da conta e não abre outra. Quando não dá,
 * os status são os de `confirmarEmail`, e 400 no campo `novaSenha` se a senha não serve.
 */
export async function criarNovaSenha(nova: NovaSenha): Promise<void> {
  await requisicao<void>('POST', '/auth/nova-senha', { corpo: nova })
  // Se este navegador estava na conta, a sessão dele também acabou, e o token CSRF com ela.
  descartarTokenCsrf()
}

/** A senha está certa, mas falta confirmar o e-mail? O título é o de `EmailNaoConfirmadoException`. */
export function faltaConfirmarOEmail(erro: unknown): boolean {
  return (
    erro instanceof ErroDaApi &&
    erro.status === 403 &&
    erro.titulo === 'E-mail não confirmado'
  )
}

/** Encerra a sessão no servidor. Sem sessão, também dá certo (204). */
export async function sair(): Promise<void> {
  await requisicao<void>('POST', '/auth/sair')
  descartarTokenCsrf()
}

/**
 * Troca a senha. Senha atual errada gera status 400 no campo `senhaAtual`; muitas tentativas,
 * 429. As outras sessões da conta são encerradas; esta continua.
 */
export function trocarSenha(troca: TrocaDeSenha): Promise<void> {
  return requisicao('PUT', '/eu/senha', { corpo: troca })
}

/**
 * Exclui a conta e todos os dados dela, sem volta. Senha errada gera status 400 no campo `senha`;
 * muitas tentativas, 429.
 */
export async function excluirConta(exclusao: ExclusaoDeConta): Promise<void> {
  await requisicao<void>('DELETE', '/eu', { corpo: exclusao })
  descartarTokenCsrf()
}
