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
     * Palavras que o banco põe em volta do nome da loja ou da pessoa e que mudam de um lançamento
     * para outro ("Pix enviado para", "Compra no débito", "Pagamento de boleto efetuado", o ".com"
     * do site). A chave tolerante tira todas.
     */
    private static final java.util.Set<String> PALAVRAS_DO_BANCO = java.util.Set.of(
            "pix", "enviado", "enviada", "recebido", "recebida", "pelo", "pela", "para", "transferencia",
            "ted", "doc", "compra", "compras", "debito", "credito", "cartao", "pagamento", "pagto", "pgto",
            "pag", "boleto", "efetuado", "efetuada", "parcela", "parc", "estabelecimento", "online", "com",
            "www", "ltda", "eireli", "epp");

    /** Quantas palavras da descrição identificam a loja na chave tolerante. */
    private static final int PALAVRAS_DA_CHAVE_TOLERANTE = 2;

    /**
     * Uma chave mais solta que {@link #chave} para o histórico (#327): sem as palavras que o banco
     * põe em volta ({@link #PALAVRAS_DO_BANCO}), sem pedaços de código (palavras de 1 e 2 letras) e
     * só com as {@value #PALAVRAS_DA_CHAVE_TOLERANTE} primeiras palavras que sobram, porque a cidade e
     * os códigos costumam vir depois do nome. {@code "UBER *TRIP SAO PAULO BR"} e
     * {@code "Uber *Trip 1234 Belo Horizonte"} dão {@code "uber trip"}; {@code "Pix enviado para Maria
     * Souza"} e {@code "Transferência enviada pelo Pix - MARIA SOUZA"} dão {@code "maria souza"}.
     * Sem nada que sobre, {@code null}.
     */
    static String chaveTolerante(String descricao) {
        String chave = chave(descricao);
        if (chave == null) {
            return null;
        }
        String tolerante = java.util.Arrays.stream(chave.split(" "))
                .filter(palavra -> palavra.length() > 2 && !PALAVRAS_DO_BANCO.contains(palavra))
                .limit(PALAVRAS_DA_CHAVE_TOLERANTE)
                .collect(java.util.stream.Collectors.joining(" "));
        return tolerante.isEmpty() ? null : tolerante;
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
