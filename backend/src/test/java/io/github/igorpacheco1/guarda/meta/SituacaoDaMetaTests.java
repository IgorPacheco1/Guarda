package io.github.igorpacheco1.guarda.meta;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.time.YearMonth;

import static org.assertj.core.api.Assertions.assertThat;

/** As contas de uma meta (#443, ADR-0047), sem Spring e sem banco. */
class SituacaoDaMetaTests {

    private static final YearMonth JANEIRO = YearMonth.of(2027, 1);

    private static SituacaoDaMeta situacao(String valor, String guardado, YearMonth prazo) {
        return SituacaoDaMeta.de(new BigDecimal(valor), new BigDecimal(guardado), prazo, JANEIRO);
    }

    @Test
    void semPrazoMostraSoQuantoFalta() {
        SituacaoDaMeta situacao = situacao("3000.00", "1200.00", null);

        assertThat(situacao.falta()).isEqualByComparingTo("1800");
        assertThat(situacao.percentual()).isEqualByComparingTo("40.0");
        assertThat(situacao.alcancada()).isFalse();
        assertThat(situacao.porMes()).isNull();
    }

    /** De janeiro a julho são 7 meses, contando os dois. */
    @ParameterizedTest
    @CsvSource({
            "2027-07, 257.15", // 1800 / 7 = 257,142...: para cima, senão faltaria um centavo no fim
            "2027-06, 300.00",
            "2027-01, 1800.00",
            "2028-01, 138.47"})
    void comPrazoDivideOQueFaltaPelosMesesContandoOAtual(String prazo, String porMes) {
        assertThat(situacao("3000.00", "1200.00", YearMonth.parse(prazo)).porMes()).isEqualByComparingTo(porMes);
    }

    @Test
    void comOPrazoVencidoNaoHaQuantoPorMes() {
        SituacaoDaMeta situacao = situacao("3000.00", "1200.00", YearMonth.of(2026, 12));

        assertThat(situacao.porMes()).isNull();
        assertThat(situacao.falta()).isEqualByComparingTo("1800");
    }

    @Test
    void alcancadaQuandoChegaNoValorOuPassaDele() {
        YearMonth julho = YearMonth.of(2027, 7);

        for (String guardado : new String[]{"3000.00", "3500.00"}) {
            SituacaoDaMeta situacao = situacao("3000.00", guardado, julho);
            assertThat(situacao.alcancada()).as(guardado).isTrue();
            assertThat(situacao.falta()).as(guardado).isEqualByComparingTo("0");
            assertThat(situacao.porMes()).as(guardado).isNull();
        }
        assertThat(situacao("3000.00", "3500.00", julho).percentual()).isEqualByComparingTo("116.6");
    }

    @Test
    void aPorcentagemNaoArredondaParaCima() {
        SituacaoDaMeta quase = situacao("3000.00", "2999.99", null);

        assertThat(quase.percentual()).isEqualByComparingTo("99.9");
        assertThat(quase.alcancada()).isFalse();
    }
}
