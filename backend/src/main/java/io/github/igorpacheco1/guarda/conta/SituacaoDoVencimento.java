package io.github.igorpacheco1.guarda.conta;

/** Como está um vencimento de uma conta (#302). */
public enum SituacaoDoVencimento {

    /** Passou do dia e não foi pago. */
    ATRASADA,

    /** Ainda não venceu (ou vence hoje) e não foi pago. */
    EM_ABERTO,

    /** Pago ou recebido: tem um lançamento. */
    PAGA
}
