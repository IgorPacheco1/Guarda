package io.github.igorpacheco1.guarda.conta;

/**
 * Como uma conta se repete (ADR-0039). O banco aceita só estes nomes ({@code ck_conta_repeticao},
 * V12): a entidade grava o nome, nunca a posição.
 */
public enum Repeticao {

    /** Um vencimento só. */
    NAO_REPETE,

    /** Todo mês, no mesmo dia (dia 31 cai no último dia dos meses mais curtos), para sempre ou por alguns meses. */
    MENSAL,

    /** Todo ano, no mesmo dia e mês (29/02 cai em 28/02 nos anos que não são bissextos). */
    ANUAL,

    /** Todo mês, um número certo de vezes (de 2 a 120). */
    PARCELADA
}
