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
     * A descrição reduzida ao que identifica o estabelecimento, para comparar com o histórico da
     * pessoa (categoria sugerida, #275): sem acento, sem maiúscula, sem números nem pontuação.
     * {@code "IFOOD *Restaurante 1234"} e {@code "iFood restaurante"} dão a mesma chave. Vazia vira
     * {@code null}.
     */
    static String chave(String descricao) {
        if (descricao == null) {
            return null;
        }
        String chave = java.text.Normalizer.normalize(descricao, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(java.util.Locale.ROOT)
                .replaceAll("[^a-z]+", " ")
                .strip();
        return chave.isEmpty() ? null : chave;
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

    /** Quanto de um campo do extrato uma mensagem de erro repete. */
    static final int TAMANHO_DO_TRECHO = 40;

    /**
     * Um pedaço do arquivo para repetir numa mensagem de erro ou na amostra do CSV (revisão do M8,
     * #279): sem caracteres de controle e cortado em {@code maximo} caracteres, com reticências. Um
     * campo enorme (por engano ou de propósito) não volta inteiro na resposta.
     */
    static String trecho(String texto, int maximo) {
        String limpo = texto.replaceAll("\\p{Cntrl}", " ").strip();
        return limpo.length() > maximo ? limpo.substring(0, maximo).strip() + "…" : limpo;
    }

    /** O maior número que um extrato escreve: mais que isso não é um valor de verdade. */
    private static final int TAMANHO_MAXIMO_DO_NUMERO = 30;

    /**
     * {@code true} se o texto é um número como os extratos escrevem: sinal opcional e grupos de
     * dígitos separados por um ponto ou uma vírgula ({@code -12.50}, {@code 1.234,56}), com no máximo
     * {@code maximoDeSeparadores} separadores. Sem expressão regular: o texto vem de fora, e um laço
     * simples nunca trava (ReDoS, alerta do CodeQL).
     */
    static boolean ehNumero(String texto, int maximoDeSeparadores) {
        if (texto.isEmpty() || texto.length() > TAMANHO_MAXIMO_DO_NUMERO) {
            return false;
        }
        int inicio = texto.charAt(0) == '+' || texto.charAt(0) == '-' ? 1 : 0;
        int separadores = 0;
        boolean anteriorEraDigito = false;
        for (int i = inicio; i < texto.length(); i++) {
            char c = texto.charAt(i);
            if (c >= '0' && c <= '9') {
                anteriorEraDigito = true;
            } else if ((c == '.' || c == ',') && anteriorEraDigito) {
                separadores++;
                anteriorEraDigito = false;
            } else {
                return false;
            }
        }
        return anteriorEraDigito && separadores <= maximoDeSeparadores;
    }
}
