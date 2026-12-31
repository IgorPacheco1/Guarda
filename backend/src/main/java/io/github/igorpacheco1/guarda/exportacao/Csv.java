package io.github.igorpacheco1.guarda.exportacao;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.stream.Collectors;

/**
 * Monta as linhas dos CSV da exportação no padrão brasileiro (ADR-0036): separador {@code ;},
 * vírgula decimal, data {@code dd/MM/aaaa} e linhas terminadas em {@code \r\n}, como o Excel espera.
 *
 * <p>Código nosso, sem biblioteca: as regras são poucas e ficam todas aqui, testadas.
 */
final class Csv {

    /** Marca de ordem de bytes do UTF-8: sem ela, o Excel abre o arquivo com os acentos trocados. */
    static final String BOM = "﻿";

    static final String SEPARADOR = ";";
    static final String FIM_DE_LINHA = "\r\n";

    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /**
     * Começos que fazem a planilha tratar a célula como fórmula. Uma descrição como
     * {@code =HYPERLINK(...)} viraria um link ao abrir o arquivo (CSV injection).
     */
    private static final String INICIOS_PERIGOSOS = "=+-@\t\r";

    /** O mês da fatura: {@code 01/2027}. */
    private static final DateTimeFormatter MES = DateTimeFormatter.ofPattern("MM/yyyy");

    private Csv() {
    }

    /** Uma linha completa: as células escapadas, separadas por {@code ;}, com o fim de linha. */
    static String linha(String... celulas) {
        return Arrays.stream(celulas).map(Csv::celula).collect(Collectors.joining(SEPARADOR)) + FIM_DE_LINHA;
    }

    /**
     * Uma célula pronta para o CSV.
     *
     * <ol>
     *   <li>{@code null} vira célula vazia;</li>
     *   <li>texto que começa como fórmula ganha um {@code '} na frente, para a planilha mostrar o
     *       texto em vez de executar;</li>
     *   <li>texto com {@code ;}, aspas ou quebra de linha vai entre aspas, e as aspas de dentro são
     *       dobradas ({@code "} vira {@code ""}), como manda o formato CSV.</li>
     * </ol>
     */
    static String celula(String valor) {
        if (valor == null || valor.isEmpty()) {
            return "";
        }
        String texto = INICIOS_PERIGOSOS.indexOf(valor.charAt(0)) >= 0 ? "'" + valor : valor;
        if (texto.contains(SEPARADOR) || texto.contains("\"") || texto.contains("\n") || texto.contains("\r")) {
            return "\"" + texto.replace("\"", "\"\"") + "\"";
        }
        return texto;
    }

    /** {@code 1234.5} vira {@code 1234,50}: sempre duas casas e sem separador de milhar, que a planilha leria errado. */
    static String valor(BigDecimal valor) {
        return valor.setScale(2).toPlainString().replace('.', ',');
    }

    /** {@code 2027-01-01} vira {@code 01/2027}; {@code null} (fora do cartão), vazio. */
    static String mes(LocalDate mes) {
        return mes == null ? "" : MES.format(mes);
    }

    /** {@code 2026-11-03} vira {@code 03/11/2026}. */
    static String data(LocalDate data) {
        return DATA.format(data);
    }
}
