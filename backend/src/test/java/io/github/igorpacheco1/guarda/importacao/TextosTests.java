package io.github.igorpacheco1.guarda.importacao;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/** O que os leitores de extrato fazem igual com o texto (#273). */
class TextosTests {

    @Test
    void utf8ComOuSemBomEWindows1252() {
        assertThat(Textos.decodificar("Pão".getBytes(StandardCharsets.UTF_8))).isEqualTo("Pão");
        assertThat(Textos.decodificar("﻿Pão".getBytes(StandardCharsets.UTF_8))).isEqualTo("Pão");
        assertThat(Textos.decodificar("Pão".getBytes(Textos.WINDOWS_1252))).isEqualTo("Pão");
    }

    @Test
    void descricaoSemEspacosRepetidosNemCaracteresDeControle() {
        assertThat(Textos.descricao("  PADARIA \t  PÃO\u0000 ")).isEqualTo("PADARIA PÃO");
        assertThat(Textos.descricao("   ")).isNull();
        assertThat(Textos.descricao(null)).isNull();
    }

    @Test
    void chaveDoHistoricoIgnoraAcentoMaiusculaNumerosEPontuacao() {
        assertThat(Textos.chave("IFOOD *Restaurante 1234")).isEqualTo("ifood restaurante");
        assertThat(Textos.chave("iFood restaurante")).isEqualTo("ifood restaurante");
        assertThat(Textos.chave("Padaria Pão-Dourado")).isEqualTo("padaria pao dourado");
        assertThat(Textos.chave("1234 *")).isNull();
        assertThat(Textos.chave(null)).isNull();
    }

    @Test
    void chaveToleranteReconheceAMesmaLojaComCodigosCidadeEPalavrasDoBanco() {
        assertThat(Textos.chaveTolerante("UBER *TRIP SAO PAULO BR")).isEqualTo("uber trip");
        assertThat(Textos.chaveTolerante("Uber *Trip 1234 Belo Horizonte")).isEqualTo("uber trip");
        assertThat(Textos.chaveTolerante("Pix enviado para Maria Exemplo")).isEqualTo("maria exemplo");
        assertThat(Textos.chaveTolerante("Transferência enviada pelo Pix - MARIA EXEMPLO"))
                .isEqualTo("maria exemplo");
        assertThat(Textos.chaveTolerante("Compra no débito - Padaria Pão Dourado"))
                .isEqualTo("padaria pao");
        assertThat(Textos.chaveTolerante("NETFLIX.COM")).isEqualTo("netflix");
        assertThat(Textos.chaveTolerante("Pix enviado 12/11")).isNull();
        assertThat(Textos.chaveTolerante(null)).isNull();
    }

    @Test
    void numeroComoOsExtratosEscrevem() {
        assertThat(Textos.ehNumero("-12.50", 1)).isTrue();
        assertThat(Textos.ehNumero("+7", 1)).isTrue();
        assertThat(Textos.ehNumero("1.234,56", 2)).isTrue();
        assertThat(Textos.ehNumero("1.234,56", 1)).isFalse();
        assertThat(Textos.ehNumero("", 1)).isFalse();
        assertThat(Textos.ehNumero("-", 1)).isFalse();
        assertThat(Textos.ehNumero("12.", 1)).isFalse();
        assertThat(Textos.ehNumero(".5", 1)).isFalse();
        assertThat(Textos.ehNumero("1..2", 2)).isFalse();
        assertThat(Textos.ehNumero("12a", 1)).isFalse();
        assertThat(Textos.ehNumero("1".repeat(31), 1)).isFalse();
    }

    @Test
    void trechoDoArquivoNasMensagensSemControleECortado() {
        assertThat(Textos.trecho("  R$ 5 ", 40)).isEqualTo("R$ 5");
        assertThat(Textos.trecho("a\u0000b\nc", 40)).isEqualTo("a b c");
        assertThat(Textos.trecho("x".repeat(100), 40)).isEqualTo("x".repeat(40) + "…");
    }
}
