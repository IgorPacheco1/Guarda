package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.categoria.TipoCategoria;

/**
 * Conta a pagar ou a receber, como a pessoa escolhe no "Adicionar ao calendário" (#304). Não é
 * gravado: vem do tipo da categoria da conta (ADR-0039).
 */
public enum TipoDeConta {

    /** Categoria de despesa. */
    PAGAR(TipoCategoria.DESPESA),

    /** Categoria de receita. */
    RECEBER(TipoCategoria.RECEITA);

    private final TipoCategoria tipoDaCategoria;

    TipoDeConta(TipoCategoria tipoDaCategoria) {
        this.tipoDaCategoria = tipoDaCategoria;
    }

    public static TipoDeConta de(TipoCategoria tipo) {
        return tipo == TipoCategoria.RECEITA ? RECEBER : PAGAR;
    }

    public TipoCategoria tipoDaCategoria() {
        return tipoDaCategoria;
    }
}
