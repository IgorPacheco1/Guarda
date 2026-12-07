package io.github.igorpacheco1.guarda.importacao;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/** O tipo do arquivo da importação, conferido pelo conteúdo (#275, ADR-0038). */
class TipoDoArquivoTests {

    @Test
    void ofx1Ofx2ComEspacosOuComBomSaoOfx() {
        assertThat(ImportacaoService.pareceOfx(bytes("OFXHEADER:100\n\n<OFX>"))).isTrue();
        assertThat(ImportacaoService.pareceOfx(bytes("  <?xml version=\"1.0\"?>\n<OFX></OFX>"))).isTrue();
        assertThat(ImportacaoService.pareceOfx(bytes("﻿ofxheader:100\n<ofx>"))).isTrue();
    }

    @Test
    void semATagOfxOuComOutroComecoNaoEOfx() {
        assertThat(ImportacaoService.pareceOfx(bytes("OFXHEADER:100\n\nnada"))).isFalse();
        assertThat(ImportacaoService.pareceOfx(bytes("<?xml version=\"1.0\"?><nota/>"))).isFalse();
        assertThat(ImportacaoService.pareceOfx(bytes("Data;Valor\n<OFX>"))).isFalse();
    }

    @Test
    void textoDeExtratoNaoEBinario() {
        assertThat(ImportacaoService.pareceBinario(bytes("Data;Valor\r\n03/11/2026;\t-5,00\n"))).isFalse();
        assertThat(ImportacaoService.pareceBinario("Pão".getBytes(Textos.WINDOWS_1252))).isFalse();
    }

    @Test
    void pdfZipEByteZeroSaoBinarios() {
        assertThat(ImportacaoService.pareceBinario(new byte[]{'%', 'P', 'D', 'F', 0x01})).isTrue();
        assertThat(ImportacaoService.pareceBinario(new byte[]{'P', 'K', 0x03, 0x04})).isTrue();
        byte[] zeroNoFim = new byte[5000];
        java.util.Arrays.fill(zeroNoFim, (byte) 'a');
        zeroNoFim[4999] = 0;
        assertThat(ImportacaoService.pareceBinario(zeroNoFim)).isTrue();
    }

    private static byte[] bytes(String texto) {
        return texto.getBytes(StandardCharsets.UTF_8);
    }
}
