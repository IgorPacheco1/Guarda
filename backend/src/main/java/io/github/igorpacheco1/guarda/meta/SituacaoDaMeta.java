package io.github.igorpacheco1.guarda.meta;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;

/**
 * As contas de uma meta (ADR-0047), sem banco e sem Spring.
 *
 * @param falta      quanto falta para chegar lá; zero se já chegou
 * @param percentual quanto já foi guardado, com uma casa, sempre para baixo: 99,96% não aparece como 100%
 * @param alcancada  se já chegou no valor. Passar dele continua alcançada
 * @param porMes     quanto guardar por mês para chegar no prazo; {@code null} sem prazo, com ele vencido ou se
 *                   já chegou
 */
public record SituacaoDaMeta(BigDecimal falta, BigDecimal percentual, boolean alcancada, BigDecimal porMes) {

    private static final BigDecimal CEM = BigDecimal.valueOf(100);
    private static final BigDecimal ZERO_REAIS = new BigDecimal("0.00");

    static SituacaoDaMeta de(BigDecimal valor, BigDecimal guardado, YearMonth prazo, YearMonth mesAtual) {
        boolean alcancada = guardado.compareTo(valor) >= 0;
        BigDecimal falta = alcancada ? ZERO_REAIS : valor.subtract(guardado);
        BigDecimal percentual = guardado.multiply(CEM).divide(valor, 1, RoundingMode.DOWN);
        return new SituacaoDaMeta(falta, percentual, alcancada,
                alcancada ? null : porMes(falta, prazo, mesAtual));
    }

    /** Divide pelos meses até o prazo, contando o atual, e arredonda para cima: assim nunca falta um centavo. */
    private static BigDecimal porMes(BigDecimal falta, YearMonth prazo, YearMonth mesAtual) {
        if (prazo == null || prazo.isBefore(mesAtual)) {
            return null;
        }
        long meses = ChronoUnit.MONTHS.between(mesAtual, prazo) + 1;
        return falta.divide(BigDecimal.valueOf(meses), 2, RoundingMode.UP);
    }
}
