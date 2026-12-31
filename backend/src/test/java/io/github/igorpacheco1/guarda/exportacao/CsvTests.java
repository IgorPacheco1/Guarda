package io.github.igorpacheco1.guarda.exportacao;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** Regras do CSV da exportação (ADR-0036): escape, CSV injection e o padrão brasileiro. */
class CsvTests {

    @Test
    void textoComumFicaComoEsta() {
        assertThat(Csv.celula("Padaria Pão de Mel")).isEqualTo("Padaria Pão de Mel");
    }

    @Test
    void nuloOuVazioViraCelulaVazia() {
        assertThat(Csv.celula(null)).isEmpty();
        assertThat(Csv.celula("")).isEmpty();
    }

    @Test
    void pontoEVirgulaVaiEntreAspas() {
        assertThat(Csv.celula("pão; leite")).isEqualTo("\"pão; leite\"");
    }

    @Test
    void aspasSaoDobradasEOTextoVaiEntreAspas() {
        assertThat(Csv.celula("o \"melhor\" café")).isEqualTo("\"o \"\"melhor\"\" café\"");
    }

    @Test
    void quebraDeLinhaVaiEntreAspas() {
        assertThat(Csv.celula("linha 1\nlinha 2")).isEqualTo("\"linha 1\nlinha 2\"");
        assertThat(Csv.celula("linha 1\r\nlinha 2")).isEqualTo("\"linha 1\r\nlinha 2\"");
    }

    @ParameterizedTest
    @ValueSource(strings = {"=1+1", "+55 31", "-desconto", "@SOMA(A1)", "\tcom tab"})
    void comecoDeFormulaGanhaApostrofo(String perigoso) {
        assertThat(Csv.celula(perigoso)).isEqualTo("'" + perigoso);
    }

    @Test
    void formulaComPontoEVirgulaGanhaApostrofoEAspas() {
        assertThat(Csv.celula("=HYPERLINK(\"x\";\"y\")")).isEqualTo("\"'=HYPERLINK(\"\"x\"\";\"\"y\"\")\"");
    }

    @Test
    void retornoNoComecoGanhaApostrofoEAspas() {
        assertThat(Csv.celula("\rtexto")).isEqualTo("\"'\rtexto\"");
    }

    @Test
    void sinalNoMeioDoTextoNaoMuda() {
        assertThat(Csv.celula("café = bom")).isEqualTo("café = bom");
    }

    @Test
    void linhaJuntaAsCelulasComPontoEVirgulaETerminaEmCrlf() {
        assertThat(Csv.linha("a", "b;c", null)).isEqualTo("a;\"b;c\";\r\n");
    }

    @Test
    void valorComVirgulaDecimalEDuasCasasSemMilhar() {
        assertThat(Csv.valor(new BigDecimal("1234.5"))).isEqualTo("1234,50");
        assertThat(Csv.valor(new BigDecimal("0.07"))).isEqualTo("0,07");
        assertThat(Csv.valor(new BigDecimal("10"))).isEqualTo("10,00");
    }

    @Test
    void dataNoFormatoDiaMesAno() {
        assertThat(Csv.data(LocalDate.of(2026, 1, 5))).isEqualTo("05/01/2026");
    }

    @Test
    void mesDaFaturaSaiComOAnoEForaDoCartaoFicaVazio() {
        assertThat(Csv.mes(LocalDate.of(2027, 1, 1))).isEqualTo("01/2027");
        assertThat(Csv.mes(null)).isEmpty();
    }
}
