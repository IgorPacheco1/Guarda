package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.cartao.dto.ResumoDaFatura;

import java.math.BigDecimal;

/**
 * O que a lista de cartões mostra das faturas de um cartão (#405).
 *
 * @param limiteUsado tudo que ainda não foi pago, com as parcelas futuras
 * @param aPagar      a fatura fechada mais antiga que ainda não foi paga, ou {@code null}
 * @param aberta      a que recebe as compras de hoje, com o total até agora
 */
public record FaturasDoCartao(BigDecimal limiteUsado, ResumoDaFatura aPagar, ResumoDaFatura aberta) {
}
