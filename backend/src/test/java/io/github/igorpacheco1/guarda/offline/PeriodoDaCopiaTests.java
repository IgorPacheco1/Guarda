package io.github.igorpacheco1.guarda.offline;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** Testes de unidade do período da cópia para usar sem internet (#333, ADR-0041). */
class PeriodoDaCopiaTests {

    @Test
    void cobreOsUltimos12MesesInteirosETresMesesAFrenteDeVencimentos() {
        PeriodoDaCopia periodo = PeriodoDaCopia.aPartirDe(LocalDate.of(2026, 12, 10));

        assertThat(periodo.de()).isEqualTo(LocalDate.of(2026, 1, 1));
        assertThat(periodo.ate()).isEqualTo(LocalDate.of(2026, 12, 31));
        assertThat(periodo.vencimentosAte()).isEqualTo(LocalDate.of(2027, 3, 31));
    }

    @Test
    void naViradaDoAnoComecaNoAnoAnterior() {
        PeriodoDaCopia periodo = PeriodoDaCopia.aPartirDe(LocalDate.of(2026, 1, 15));

        assertThat(periodo.de()).isEqualTo(LocalDate.of(2025, 2, 1));
        assertThat(periodo.ate()).isEqualTo(LocalDate.of(2026, 1, 31));
        assertThat(periodo.vencimentosAte()).isEqualTo(LocalDate.of(2026, 4, 30));
    }

    @Test
    void noUltimoDiaDoMesOFimDosVencimentosCaiNoUltimoDiaDoMesCurto() {
        PeriodoDaCopia periodo = PeriodoDaCopia.aPartirDe(LocalDate.of(2026, 11, 30));

        assertThat(periodo.de()).isEqualTo(LocalDate.of(2025, 12, 1));
        assertThat(periodo.ate()).isEqualTo(LocalDate.of(2026, 11, 30));
        assertThat(periodo.vencimentosAte()).isEqualTo(LocalDate.of(2027, 2, 28));
    }

    @Test
    void usaODiaDeBrasiliaENaoODeUtc() {
        // 01/01/2027 às 02:00 UTC ainda é 31/12/2026 às 23:00 em Brasília.
        PeriodoDaCopia periodo = PeriodoDaCopia.em(Instant.parse("2027-01-01T02:00:00Z"));

        assertThat(periodo.de()).isEqualTo(LocalDate.of(2026, 1, 1));
        assertThat(periodo.ate()).isEqualTo(LocalDate.of(2026, 12, 31));
    }
}
