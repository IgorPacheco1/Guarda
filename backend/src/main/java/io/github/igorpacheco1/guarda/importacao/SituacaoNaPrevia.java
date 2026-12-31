package io.github.igorpacheco1.guarda.importacao;

/**
 * O que a prévia diz de cada lançamento do extrato (#275, ADR-0038). A tela de revisão (#278)
 * deixa marcados só os {@link #NOVO} e os {@link #FORA_DO_CARTAO}.
 */
public enum SituacaoNaPrevia {

    /** Não parece com nada que já está no app. */
    NOVO,

    /** Tem a data, o valor e o tipo de um lançamento que já existe (feito à mão, por exemplo). */
    TALVEZ_JA_LANCADO,

    /** O mesmo lançamento do banco já foi importado antes (mesmo id externo, V11). */
    JA_IMPORTADO,

    /**
     * Numa fatura (#410): a compra já está no app, mas fora do cartão. Confirmar leva o lançamento que já
     * existe para o cartão, em vez de criar outro.
     */
    FORA_DO_CARTAO,

    /** O pagamento da fatura (#410), no extrato da conta ou na própria fatura. As compras já são o gasto. */
    PAGAMENTO_DA_FATURA
}
