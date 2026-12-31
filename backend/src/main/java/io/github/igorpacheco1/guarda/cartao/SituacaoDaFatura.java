package io.github.igorpacheco1.guarda.cartao;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;

/** Como está uma fatura (#405, ADR-0045). É calculada, nunca gravada. */
public enum SituacaoDaFatura {

    /** Ainda não abriu: só tem as parcelas que já estão certas. */
    FUTURA,

    /** Recebe as compras de hoje. */
    ABERTA,

    /** Não recebe mais compras e ainda não venceu (ou vence hoje). Também a que passou sem nada a pagar. */
    FECHADA,

    /** Passou do vencimento, tem o que pagar e não foi paga. */
    ATRASADA,

    /** Marcada como paga pela pessoa, em qualquer momento. */
    PAGA;

    static SituacaoDaFatura de(CicloDaFatura ciclo, YearMonth fatura, LocalDate hoje, BigDecimal total, boolean paga) {
        if (paga) {
            return PAGA;
        }
        // A aberta é a que receberia uma compra feita hoje.
        int emRelacaoAAberta = fatura.compareTo(ciclo.faturaDaCompra(hoje));
        if (emRelacaoAAberta > 0) {
            return FUTURA;
        }
        if (emRelacaoAAberta == 0) {
            return ABERTA;
        }
        // Sem compras, ou só com estornos, não há o que atrasar.
        return total.signum() > 0 && hoje.isAfter(ciclo.vencimento(fatura)) ? ATRASADA : FECHADA;
    }
}
