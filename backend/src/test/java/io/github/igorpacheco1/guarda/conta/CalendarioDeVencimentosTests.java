package io.github.igorpacheco1.guarda.conta;

import io.github.igorpacheco1.guarda.conta.CalendarioDeVencimentos.Vencimento;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** As regras de data dos vencimentos (#302, ADR-0039), sem Spring e sem banco. */
class CalendarioDeVencimentosTests {

    private static LocalDate dia(int ano, int mes, int dia) {
        return LocalDate.of(ano, mes, dia);
    }

    private static List<LocalDate> datas(List<Vencimento> vencimentos) {
        return vencimentos.stream().map(Vencimento::data).toList();
    }

    @Test
    void naoRepeteTemUmVencimentoSo() {
        assertThat(datas(CalendarioDeVencimentos.entre(dia(2026, 12, 5), Repeticao.NAO_REPETE, null,
                dia(2026, 12, 1), dia(2027, 12, 31)))).containsExactly(dia(2026, 12, 5));
        assertThat(CalendarioDeVencimentos.entre(dia(2026, 12, 5), Repeticao.NAO_REPETE, null,
                dia(2027, 1, 1), dia(2027, 12, 31))).isEmpty();
    }

    @Test
    void todoMesNoDia31CaiNoUltimoDiaDosMesesCurtosEVoltaAo31() {
        assertThat(datas(CalendarioDeVencimentos.entre(dia(2026, 1, 31), Repeticao.MENSAL, null,
                dia(2026, 1, 1), dia(2026, 5, 31))))
                .containsExactly(dia(2026, 1, 31), dia(2026, 2, 28), dia(2026, 3, 31), dia(2026, 4, 30), dia(2026, 5, 31));
    }

    @Test
    void todoMesAtravessaOAno() {
        assertThat(datas(CalendarioDeVencimentos.entre(dia(2026, 11, 10), Repeticao.MENSAL, null,
                dia(2026, 12, 1), dia(2027, 2, 28))))
                .containsExactly(dia(2026, 12, 10), dia(2027, 1, 10), dia(2027, 2, 10));
    }

    @Test
    void todoAnoNo29DeFevereiroCaiEm28NosAnosQueNaoSaoBissextos() {
        assertThat(datas(CalendarioDeVencimentos.entre(dia(2024, 2, 29), Repeticao.ANUAL, null,
                dia(2024, 1, 1), dia(2028, 12, 31))))
                .containsExactly(dia(2024, 2, 29), dia(2025, 2, 28), dia(2026, 2, 28), dia(2027, 2, 28), dia(2028, 2, 29));
    }

    @Test
    void parceladaNumeraAsParcelasEPara() {
        List<Vencimento> vencimentos = CalendarioDeVencimentos.entre(dia(2026, 10, 20), Repeticao.PARCELADA, 10,
                dia(2026, 12, 1), dia(2030, 12, 31));

        assertThat(vencimentos).first().isEqualTo(new Vencimento(dia(2026, 12, 20), 3));
        assertThat(vencimentos).last().isEqualTo(new Vencimento(dia(2027, 7, 20), 10));
        assertThat(vencimentos).hasSize(8);
        assertThat(CalendarioDeVencimentos.ultimo(dia(2026, 10, 20), 10)).isEqualTo(dia(2027, 7, 20));
    }

    @Test
    void todoMesComFimNumeraEPara() {
        // Dia 31 e virada de ano: 4 meses a partir de 31/12.
        assertThat(CalendarioDeVencimentos.entre(dia(2026, 12, 31), Repeticao.MENSAL, 4,
                dia(2026, 1, 1), dia(2030, 12, 31)))
                .containsExactly(new Vencimento(dia(2026, 12, 31), 1), new Vencimento(dia(2027, 1, 31), 2),
                        new Vencimento(dia(2027, 2, 28), 3), new Vencimento(dia(2027, 3, 31), 4));
        assertThat(CalendarioDeVencimentos.ehVencimento(dia(2026, 12, 31), Repeticao.MENSAL, 4, dia(2027, 4, 30))).isFalse();
    }

    @Test
    void todoMesSemFimNaoNumera() {
        assertThat(CalendarioDeVencimentos.entre(dia(2026, 12, 5), Repeticao.MENSAL, null,
                dia(2026, 12, 1), dia(2026, 12, 31))).containsExactly(new Vencimento(dia(2026, 12, 5), null));
    }

    @Test
    void soEntraOPeriodoPedidoComAsPontasIncluidas() {
        assertThat(datas(CalendarioDeVencimentos.entre(dia(2016, 5, 10), Repeticao.MENSAL, null,
                dia(2026, 12, 10), dia(2026, 12, 10)))).containsExactly(dia(2026, 12, 10));
        assertThat(CalendarioDeVencimentos.entre(dia(2016, 5, 10), Repeticao.MENSAL, null,
                dia(2026, 12, 11), dia(2027, 1, 9))).isEmpty();
    }

    @Test
    void periodoAntesDoPrimeiroVencimentoOuInvertidoNaoTemNada() {
        assertThat(CalendarioDeVencimentos.entre(dia(2026, 12, 5), Repeticao.MENSAL, null,
                dia(2026, 1, 1), dia(2026, 12, 4))).isEmpty();
        assertThat(CalendarioDeVencimentos.entre(dia(2026, 12, 5), Repeticao.MENSAL, null,
                dia(2027, 1, 1), dia(2026, 1, 1))).isEmpty();
    }

    @Test
    void confereSeUmaDataEVencimentoDaRegra() {
        assertThat(CalendarioDeVencimentos.ehVencimento(dia(2026, 1, 31), Repeticao.MENSAL, null, dia(2026, 4, 30))).isTrue();
        assertThat(CalendarioDeVencimentos.ehVencimento(dia(2026, 1, 31), Repeticao.MENSAL, null, dia(2026, 4, 29))).isFalse();
        assertThat(CalendarioDeVencimentos.ehVencimento(dia(2026, 10, 20), Repeticao.PARCELADA, 10, dia(2027, 8, 20))).isFalse();
    }
}
