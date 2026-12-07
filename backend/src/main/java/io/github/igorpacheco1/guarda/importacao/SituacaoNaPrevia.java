package io.github.igorpacheco1.guarda.importacao;

/**
 * O que a prévia diz de cada lançamento do extrato (#275, ADR-0038). A tela de revisão (#278)
 * deixa marcados só os {@link #NOVO}.
 */
public enum SituacaoNaPrevia {

    /** Não parece com nada que já está no app. */
    NOVO,

    /** Tem a data, o valor e o tipo de um lançamento que já existe (feito à mão, por exemplo). */
    TALVEZ_JA_LANCADO,

    /** O mesmo lançamento do banco já foi importado antes (mesmo id externo, V11). */
    JA_IMPORTADO
}
