package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.CompraResponse;

/**
 * A compra e se ela foi lançada agora ({@code true}) ou se já existia, num reenvio idêntico
 * ({@code false}). O controller usa isso para escolher entre 201 e 200.
 */
public record ResultadoDaCompra(CompraResponse compra, boolean criada) {
}
