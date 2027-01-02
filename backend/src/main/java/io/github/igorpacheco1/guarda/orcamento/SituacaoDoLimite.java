package io.github.igorpacheco1.guarda.orcamento;

import java.math.BigDecimal;

/** Como está o gasto de uma categoria em relação ao limite do mês (ADR-0046). */
public enum SituacaoDoLimite {

    /** Menos de 80% do limite. */
    DENTRO,

    /** De 80% até o valor exato do limite. */
    PERTO_DO_LIMITE,

    /** Mais do que o limite. */
    PASSOU;

    /** 80%, como fração. Multiplicar o limite evita uma divisão, que arredondaria. */
    private static final BigDecimal AVISO = new BigDecimal("0.80");

    static SituacaoDoLimite de(BigDecimal gasto, BigDecimal limite) {
        if (gasto.compareTo(limite) > 0) {
            return PASSOU;
        }
        return gasto.compareTo(limite.multiply(AVISO)) >= 0 ? PERTO_DO_LIMITE : DENTRO;
    }
}
