package io.github.igorpacheco1.guarda.importacao;

import io.github.igorpacheco1.guarda.cartao.CicloDaFatura;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** O que a descrição do banco conta sobre o cartão (#410). As descrições são inventadas. */
class TextosDaFaturaTests {

    @Test
    void leAParcelaETiraElaDaDescricao() {
        assertThat(TextosDaFatura.parcela("Mochila - Parcela 2/10")).isEqualTo(parcela(2, 10, "Mochila"));
        assertThat(TextosDaFatura.parcela("LOJA EXEMPLO PARC 02/10")).isEqualTo(parcela(2, 10, "LOJA EXEMPLO"));
        assertThat(TextosDaFatura.parcela("LOJA*PARC.3 DE 12 SAO PAULO")).isEqualTo(parcela(3, 12, "LOJA* SAO PAULO"));
        assertThat(TextosDaFatura.parcela("Parcela 1/3")).isEqualTo(parcela(1, 3, null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"Mochila 02/10", "Parcela 5/3", "Parcela 1/99", "Parcela 0/3", "PARCELADO 2", "Parcela 2/100"})
    void semUmaParcelaDeVerdadeEAVista(String descricao) {
        assertThat(TextosDaFatura.parcela(descricao)).isEqualTo(parcela(1, 1, descricao));
    }

    @ParameterizedTest
    @ValueSource(strings = {"Pagamento de fatura", "PAGTO FATURA CARTAO 1234", "DEB AUT CARTAO CREDITO",
            "Pagamento Cartão de Crédito", "PGTO FATURA MASTERCARD"})
    void reconheceOPagamentoDaFaturaNoExtratoDaConta(String descricao) {
        assertThat(TextosDaFatura.pagaAFatura(descricao)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"Pagamento fatura Operadora Exemplo", "Compra no cartão de crédito", "Pagamento de boleto",
            "Pix enviado para Maria", "Compra no débito - Cartão Presente Loja"})
    void outrosPagamentosNaoSaoAFatura(String descricao) {
        assertThat(TextosDaFatura.pagaAFatura(descricao)).isFalse();
    }

    @Test
    void naFaturaOPagamentoNaoEEstorno() {
        assertThat(TextosDaFatura.pagamentoRecebido("Pagamento recebido")).isTrue();
        assertThat(TextosDaFatura.pagamentoRecebido("PAGTO EFETUADO 05/12")).isTrue();
        assertThat(TextosDaFatura.pagamentoRecebido("Estorno de Loja Exemplo")).isFalse();
        assertThat(TextosDaFatura.pagamentoRecebido("Pagamento cancelado Loja")).isFalse();
        assertThat(TextosDaFatura.pagamentoRecebido("PAG*Loja Exemplo")).isFalse();
        assertThat(TextosDaFatura.pagamentoRecebido(null)).isFalse();
    }

    /** Fecha 28, vence 5. A compra de 10/10 entra na fatura de novembro; a 2ª parcela, na de dezembro. */
    @Test
    void oDiaDaParcelaSegueAFaturaEscolhida() {
        FaturaDeDestino dezembro = new FaturaDeDestino(UUID.randomUUID(), new CicloDaFatura(28, 5), YearMonth.of(2026, 12));

        // O banco repetiu o dia da compra: a 2ª parcela conta em novembro.
        assertThat(dezembro.dataDaParcela(LocalDate.of(2026, 10, 10), 2)).isEqualTo(LocalDate.of(2026, 11, 10));
        // O banco já pôs o dia da parcela.
        assertThat(dezembro.dataDaParcela(LocalDate.of(2026, 11, 10), 2)).isEqualTo(LocalDate.of(2026, 11, 10));
        assertThat(dezembro.dataDaParcela(LocalDate.of(2026, 11, 10), 1)).isEqualTo(LocalDate.of(2026, 11, 10));
    }

    private static TextosDaFatura.Parcela parcela(int numero, int total, String descricao) {
        return new TextosDaFatura.Parcela(numero, total, descricao);
    }
}
