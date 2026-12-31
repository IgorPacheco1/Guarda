package io.github.igorpacheco1.guarda.cartao;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** A divisão em centavos (#404), sem Spring e sem banco. */
class DivisaoEmParcelasTests {

    private static List<BigDecimal> valores(String... valores) {
        return List.of(valores).stream().map(BigDecimal::new).toList();
    }

    @Test
    void osCentavosQueSobramVaoNaPrimeira() {
        assertThat(DivisaoEmParcelas.dividir(new BigDecimal("100.00"), 3)).isEqualTo(valores("33.34", "33.33", "33.33"));
        assertThat(DivisaoEmParcelas.dividir(new BigDecimal("399.90"), 4))
                .isEqualTo(valores("99.99", "99.97", "99.97", "99.97"));
    }

    @Test
    void aVistaEDivisaoExata() {
        assertThat(DivisaoEmParcelas.dividir(new BigDecimal("52.9"), 1)).isEqualTo(valores("52.90"));
        assertThat(DivisaoEmParcelas.dividir(new BigDecimal("90"), 3)).isEqualTo(valores("30.00", "30.00", "30.00"));
    }

    @Test
    void aSomaESempreOValorDaCompra() {
        for (int centavos = 24; centavos < 2_000; centavos += 7) {
            BigDecimal valor = BigDecimal.valueOf(centavos, 2);
            for (int parcelas = 1; parcelas <= 24; parcelas++) {
                List<BigDecimal> partes = DivisaoEmParcelas.dividir(valor, parcelas);
                assertThat(partes).as("%s em %dx", valor, parcelas).hasSize(parcelas).allMatch(p -> p.signum() > 0);
                assertThat(partes.stream().reduce(BigDecimal.ZERO, BigDecimal::add)).isEqualByComparingTo(valor);
            }
        }
    }
}
