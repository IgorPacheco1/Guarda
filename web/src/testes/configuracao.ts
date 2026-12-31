import '@testing-library/jest-dom/vitest'
// IndexedDB falso (o jsdom não tem um): a fila do lançamento offline usa o IndexedDB (#100).
import 'fake-indexeddb/auto'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import { salvarEdicaoVista } from '../apresentacao/edicoes.ts'
import { apagarBancoDosTestes } from '../fila/banco.ts'
import { reiniciarAtualizacaoDosTestes } from '../offline/atualizacao.ts'
import { sessaoPadrao } from './dados.ts'
import { enviarFormularioComoNoNavegador } from './formulario.ts'
import {
  contarPedidos,
  esperarPedidosTerminarem,
} from './pedidosEmAndamento.ts'
import { servidor } from './servidor.ts'

// Liga o servidor falso antes dos testes. Pedido sem resposta combinada vira erro: assim um
// teste nunca chama uma API de verdade sem querer.
let desfazerFormulario: () => void
let desfazerContagem: () => void
beforeAll(() => {
  servidor.listen({ onUnhandledFrame: 'error' })
  // Depois do servidor falso, para o formulário chegar nele já montado (ver formulario.ts).
  desfazerFormulario = enviarFormularioComoNoNavegador()
  // Por fora de tudo: conta cada pedido que a tela faz (ver pedidosEmAndamento.ts).
  desfazerContagem = contarPedidos()
})
// Quem está logado e o token CSRF respondem em todo teste; o teste pode combinar outra resposta por cima.
beforeEach(() => servidor.use(...sessaoPadrao()))
// Desfaz as respostas combinadas em cada teste, para um não interferir no outro. Antes, espera os
// pedidos que o teste deixou a caminho, para nenhum cair nas respostas do teste seguinte.
// (Os afterEach rodam do último para o primeiro: este roda depois do cleanup().)
afterEach(async () => {
  await esperarPedidosTerminarem()
  servidor.resetHandlers()
})
afterAll(() => {
  desfazerContagem()
  desfazerFormulario()
  servidor.close()
})
// Apaga da tela falsa o que o teste anterior desenhou, para cada teste começar do zero.
afterEach(() => cleanup())
// Apaga o banco do aparelho (fila e categorias guardadas), para um teste não herdar a fila do outro.
afterEach(() => apagarBancoDosTestes())
// Esquece as buscas da cópia agendadas (#335): uma não cai no teste seguinte.
afterEach(() => reiniciarAtualizacaoDosTestes())
// A apresentação das funções (#433) já foi vista: os testes abrem direto na tela. Quem testa a
// apresentação apaga esta marca.
beforeEach(() => salvarEdicaoVista())
// As preferências do aparelho ficam no localStorage (#195): cada teste começa sem nenhuma.
afterEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-tema')
})

// O jsdom ainda não tem o showModal() e o close() do <dialog> (usados na folha de categoria, #192).
// Este substituto só abre, fecha e avisa com o evento "close", e fecha com Esc. O resto (foco
// preso, fundo inerte) é do navegador e é conferido à mão.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    if (this.hasAttribute('open')) return // como o navegador: já aberta, nada a fazer
    this.setAttribute('open', '')
    this.addEventListener('keydown', (evento) => {
      if (evento.key === 'Escape') this.close()
    })
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}
