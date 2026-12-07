package io.github.igorpacheco1.guarda.importacao;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;

/** O que os leitores de extrato (OFX e CSV) fazem igual com o texto (#273, ADR-0038). */
final class Textos {

    /** A codificação dos arquivos antigos dos bancos brasileiros (os acentos de "Pão" e "Saúde"). */
    static final Charset WINDOWS_1252 = Charset.forName("windows-1252");

    /** O mesmo limite da coluna {@code transacao.descricao}. */
    static final int TAMANHO_DA_DESCRICAO = 255;

    private Textos() {
    }

    /**
     * O arquivo como texto: UTF-8 quando é UTF-8 válido (sem a marca BOM do começo), e
     * Windows-1252 quando não é. Um arquivo em Windows-1252 com acentos quase nunca é UTF-8 válido,
     * então a tentativa não confunde os dois.
     */
    static String decodificar(byte[] arquivo) {
        try {
            String texto = StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(arquivo))
                    .toString();
            return texto.startsWith("﻿") ? texto.substring(1) : texto;
        } catch (CharacterCodingException e) {
            return new String(arquivo, WINDOWS_1252);
        }
    }

    /**
     * A descrição do banco pronta para guardar: sem caracteres de controle, sem espaços repetidos
     * ou nas pontas, e cortada em {@value #TAMANHO_DA_DESCRICAO} caracteres. Vazia vira {@code null}.
     */
    static String descricao(String texto) {
        if (texto == null) {
            return null;
        }
        String limpo = texto.replaceAll("\\p{Cntrl}", " ").replaceAll("\\s+", " ").strip();
        if (limpo.isEmpty()) {
            return null;
        }
        return limpo.length() > TAMANHO_DA_DESCRICAO ? limpo.substring(0, TAMANHO_DA_DESCRICAO).strip() : limpo;
    }
}
