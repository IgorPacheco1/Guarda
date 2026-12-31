package io.github.igorpacheco1.guarda.cartao;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.YearMonth;

import static org.assertj.core.api.Assertions.assertThat;

/** As datas da fatura (#403), sem Spring e sem banco. */
class CicloDaFaturaTests {

    @Test
    void fechaNoMesAnteriorQuandoOVencimentoVemAntesNoCalendario() {
        CicloDaFatura ciclo = new CicloDaFatura(28, 5);

        // Atravessa o ano: a fatura de janeiro fecha em dezembro.
        assertThat(ciclo.fechamento(YearMonth.of(2027, 1))).isEqualTo(LocalDate.of(2026, 12, 28));
        assertThat(ciclo.vencimento(YearMonth.of(2027, 1))).isEqualTo(LocalDate.of(2027, 1, 5));
    }

    @Test
    void fechaNoMesmoMesQuandoOFechamentoVemAntesDoVencimento() {
        CicloDaFatura ciclo = new CicloDaFatura(10, 17);

        assertThat(ciclo.fechamento(YearMonth.of(2027, 1))).isEqualTo(LocalDate.of(2027, 1, 10));
        assertThat(ciclo.vencimento(YearMonth.of(2027, 1))).isEqualTo(LocalDate.of(2027, 1, 17));
    }

    @Test
    void dia31CaiNoUltimoDiaDosMesesCurtosEVoltaAoDia31() {
        CicloDaFatura fecha = new CicloDaFatura(31, 8);
        assertThat(fecha.fechamento(YearMonth.of(2027, 3))).isEqualTo(LocalDate.of(2027, 2, 28));
        assertThat(fecha.fechamento(YearMonth.of(2028, 3))).isEqualTo(LocalDate.of(2028, 2, 29)); // bissexto
        assertThat(fecha.fechamento(YearMonth.of(2027, 4))).isEqualTo(LocalDate.of(2027, 3, 31));

        CicloDaFatura vence = new CicloDaFatura(20, 31);
        assertThat(vence.vencimento(YearMonth.of(2027, 4))).isEqualTo(LocalDate.of(2027, 4, 30));
        assertThat(vence.vencimento(YearMonth.of(2027, 5))).isEqualTo(LocalDate.of(2027, 5, 31));
    }

    @Test
    void aCompraNoDiaDoFechamentoVaiParaAProxima() {
        CicloDaFatura ciclo = new CicloDaFatura(28, 5);

        assertThat(ciclo.faturaDaCompra(LocalDate.of(2026, 12, 27))).isEqualTo(YearMonth.of(2027, 1));
        assertThat(ciclo.faturaDaCompra(LocalDate.of(2026, 12, 28))).isEqualTo(YearMonth.of(2027, 2));

        CicloDaFatura mesmoMes = new CicloDaFatura(10, 17);
        assertThat(mesmoMes.faturaDaCompra(LocalDate.of(2026, 12, 9))).isEqualTo(YearMonth.of(2026, 12));
        assertThat(mesmoMes.faturaDaCompra(LocalDate.of(2026, 12, 10))).isEqualTo(YearMonth.of(2027, 1));
    }

    /** Para qualquer par de dias, a fatura da compra é a única aberta: a anterior já fechou, e ela ainda não. */
    @Test
    void aFaturaDaCompraESempreAPrimeiraQueAindaVaiFechar() {
        for (int fecha = 1; fecha <= 31; fecha++) {
            for (int vence = 1; vence <= 31; vence++) {
                CicloDaFatura ciclo = new CicloDaFatura(fecha, vence);
                for (LocalDate dia = LocalDate.of(2027, 12, 1); dia.isBefore(LocalDate.of(2028, 5, 1)); dia = dia.plusDays(1)) {
                    YearMonth fatura = ciclo.faturaDaCompra(dia);
                    assertThat(ciclo.fechamento(fatura)).as("%s em %s", ciclo, dia).isAfter(dia);
                    assertThat(ciclo.fechamento(fatura.minusMonths(1))).as("%s em %s", ciclo, dia).isBeforeOrEqualTo(dia);
                }
            }
        }
    }

    @Test
    void fecharEVencerNoMesmoDiaDaUmMesDePrazo() {
        CicloDaFatura ciclo = new CicloDaFatura(10, 10);

        assertThat(ciclo.fechamento(YearMonth.of(2027, 2))).isEqualTo(LocalDate.of(2027, 1, 10));
        assertThat(ciclo.vencimento(YearMonth.of(2027, 2))).isEqualTo(LocalDate.of(2027, 2, 10));
    }
}
