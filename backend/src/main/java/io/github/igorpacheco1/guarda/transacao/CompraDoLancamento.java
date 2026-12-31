package io.github.igorpacheco1.guarda.transacao;

import java.util.UUID;

/**
 * De que cartão, compra, parcela e fatura é um lançamento (#407, ADR-0045): uma linha de
 * {@link TransacaoRepository#buscarNoCartao}.
 */
public interface CompraDoLancamento {

    UUID getTransacaoId();

    UUID getCartaoId();

    String getApelido();

    String getCor();

    UUID getCompraId();

    int getParcela();

    int getTotalDeParcelas();

    /** Como texto ("2027-02"). */
    String getFatura();
}
