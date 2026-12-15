package io.github.igorpacheco1.guarda.offline;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;

/**
 * O período que a cópia para usar sem internet cobre (#333, ADR-0041).
 *
 * <ul>
 *   <li>Lançamentos: do 1º dia do mês, 11 meses atrás, até o último dia do mês atual. São os 12
 *       meses que o app mostra sem internet, contando os lançados com data mais à frente no mês.</li>
 *   <li>Vencimentos das contas: do mesmo começo até o fim do 3º mês à frente, para o cartão
 *       "Próximas contas" e o calendário das Contas.</li>
 * </ul>
 *
 * <p>O "hoje" é o de Brasília, como na exportação: perto da meia-noite em UTC o dia ainda é outro
 * para a pessoa.
 *
 * @param de             primeiro dia coberto
 * @param ate            último dia dos lançamentos
 * @param vencimentosAte último dia dos vencimentos
 */
public record PeriodoDaCopia(LocalDate de, LocalDate ate, LocalDate vencimentosAte) {

    /** Os dias de Brasília, como no resto do app. */
    static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

    static final int MESES = 12;
    static final int MESES_DE_VENCIMENTOS_A_FRENTE = 3;

    public static PeriodoDaCopia em(Instant agora) {
        return aPartirDe(LocalDate.ofInstant(agora, FUSO));
    }

    static PeriodoDaCopia aPartirDe(LocalDate hoje) {
        LocalDate inicioDoMes = hoje.withDayOfMonth(1);
        LocalDate de = inicioDoMes.minusMonths(MESES - 1);
        LocalDate ate = hoje.with(TemporalAdjusters.lastDayOfMonth());
        LocalDate vencimentosAte = inicioDoMes.plusMonths(MESES_DE_VENCIMENTOS_A_FRENTE)
                .with(TemporalAdjusters.lastDayOfMonth());
        return new PeriodoDaCopia(de, ate, vencimentosAte);
    }
}
