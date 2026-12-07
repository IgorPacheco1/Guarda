package io.github.igorpacheco1.guarda.importacao;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** O hash do id externo (#272, ADR-0038). */
class IdExternoTests {

    private static final UUID ANA = UUID.fromString("00000000-0000-0000-0000-00000000000a");
    private static final UUID BIA = UUID.fromString("00000000-0000-0000-0000-00000000000b");

    @Test
    void temSessentaEQuatroCaracteresHexadecimaisMinusculos() {
        assertThat(IdExterno.calcular(ANA, "ofx", "0260", "12345-6", "FIT1")).matches("[0-9a-f]{64}");
    }

    @Test
    void asMesmasPartesDaoSempreOMesmoHash() {
        assertThat(IdExterno.calcular(ANA, "ofx", "0260", "12345-6", "FIT1"))
                .isEqualTo(IdExterno.calcular(ANA, "ofx", "0260", "12345-6", "FIT1"))
                .isEqualTo(IdExterno.calcular(ANA, "ofx", " 0260 ", "12345-6", "FIT1 "));
    }

    @Test
    void qualquerParteDiferenteMudaOHash() {
        String base = IdExterno.calcular(ANA, "ofx", "0260", "12345-6", "FIT1");

        assertThat(IdExterno.calcular(BIA, "ofx", "0260", "12345-6", "FIT1")).isNotEqualTo(base);
        assertThat(IdExterno.calcular(ANA, "nubank-conta", "0260", "12345-6", "FIT1")).isNotEqualTo(base);
        assertThat(IdExterno.calcular(ANA, "ofx", "0260", "12345-7", "FIT1")).isNotEqualTo(base);
        assertThat(IdExterno.calcular(ANA, "ofx", "0260", "12345-6", "FIT2")).isNotEqualTo(base);
    }

    @Test
    void oSeparadorImpedeQueJuntarPartesDiferentesDeOMesmoTexto() {
        assertThat(IdExterno.calcular(ANA, "ofx", "12", "3"))
                .isNotEqualTo(IdExterno.calcular(ANA, "ofx", "1", "23"));
    }

    @Test
    void naoGuardaAsPartesNoResultado() {
        assertThat(IdExterno.calcular(ANA, "ofx", "0260", "12345-6", "FIT1")).doesNotContain("12345");
    }

    @Test
    void recusaParteVaziaOuFaltando() {
        assertThatThrownBy(() -> IdExterno.calcular(ANA, "ofx", "0260", " ", "FIT1"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> IdExterno.calcular(ANA, "ofx", (String) null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> IdExterno.calcular(ANA, "", "FIT1"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> IdExterno.calcular(null, "ofx", "FIT1"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> IdExterno.calcular(ANA, "ofx"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
