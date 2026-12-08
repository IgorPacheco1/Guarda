package io.github.igorpacheco1.guarda.conta;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Escreve um arquivo iCalendar (RFC 5545) com eventos de dia inteiro (#304, ADR-0040).
 *
 * <p>Sem biblioteca: o formato é texto, e o app usa só uma parte pequena dele. As três regras que os
 * calendários cobram de verdade ficam aqui:
 * <ul>
 *   <li>linhas terminadas em CRLF;</li>
 *   <li>texto escapado: barra invertida, ponto e vírgula, vírgula e quebra de linha;</li>
 *   <li>linhas com mais de 75 bytes "dobradas": continuam na linha de baixo, começando com um espaço,
 *       sem cortar um caractere acentuado (que ocupa mais de um byte em UTF-8) no meio.</li>
 * </ul>
 *
 * <p>Sem Spring e sem banco, para ser testada sozinha.
 */
final class ArquivoIcs {

    static final String FIM_DE_LINHA = "\r\n";
    static final int BYTES_POR_LINHA = 75;

    /** O aviso: 1 dia antes, às 9h. O evento de dia inteiro começa à 0h; 15 horas antes são 9h do dia anterior. */
    static final String AVISO = "-PT15H";

    private static final DateTimeFormatter DATA = DateTimeFormatter.BASIC_ISO_DATE;
    private static final DateTimeFormatter DATA_E_HORA_UTC =
            DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);

    /** Começo da contagem do {@code SEQUENCE}: um número que só cresce a cada arquivo gerado. */
    private static final Instant INICIO_DA_SEQUENCIA = Instant.parse("2026-01-01T00:00:00Z");

    private ArquivoIcs() {
    }

    /**
     * Um evento de dia inteiro.
     *
     * @param uid       fixo por conta: adicionar de novo atualiza o evento, onde o calendário respeita o UID
     * @param inicio    o primeiro dia do evento
     * @param titulo    o que aparece na agenda (e no aviso)
     * @param descricao opcional ({@code null} para não ter)
     * @param regra     a repetição ({@code RRULE}, sem o nome), ou {@code null} para um dia só
     * @param excecoes  dias da repetição que não entram ({@code EXDATE}), por exemplo os já pagos
     */
    record Evento(String uid, LocalDate inicio, String titulo, String descricao, String regra,
                  List<LocalDate> excecoes) {
    }

    /** O arquivo inteiro, com o nome do calendário e os eventos. {@code agora} vai no {@code DTSTAMP}. */
    static String gerar(String nomeDoCalendario, Instant agora, List<Evento> eventos) {
        StringBuilder ics = new StringBuilder();
        linha(ics, "BEGIN:VCALENDAR");
        linha(ics, "VERSION:2.0");
        linha(ics, "PRODID:-//Guarda//Contas//PT-BR");
        linha(ics, "CALSCALE:GREGORIAN");
        linha(ics, "METHOD:PUBLISH");
        linha(ics, "X-WR-CALNAME:" + escapar(nomeDoCalendario));
        String carimbo = DATA_E_HORA_UTC.format(agora);
        // Calendários como o Google só atualizam um evento já importado se o SEQUENCE for maior.
        long sequencia = Math.max(0, (agora.getEpochSecond() - INICIO_DA_SEQUENCIA.getEpochSecond()) / 60);
        for (Evento evento : eventos) {
            linha(ics, "BEGIN:VEVENT");
            linha(ics, "UID:" + evento.uid());
            linha(ics, "DTSTAMP:" + carimbo);
            linha(ics, "SEQUENCE:" + sequencia);
            linha(ics, "DTSTART;VALUE=DATE:" + DATA.format(evento.inicio()));
            linha(ics, "DTEND;VALUE=DATE:" + DATA.format(evento.inicio().plusDays(1)));
            if (evento.regra() != null) {
                linha(ics, "RRULE:" + evento.regra());
            }
            for (LocalDate excecao : evento.excecoes()) {
                linha(ics, "EXDATE;VALUE=DATE:" + DATA.format(excecao));
            }
            linha(ics, "SUMMARY:" + escapar(evento.titulo()));
            if (evento.descricao() != null) {
                linha(ics, "DESCRIPTION:" + escapar(evento.descricao()));
            }
            // Dia inteiro sem ocupar a agenda: não aparece como "ocupado".
            linha(ics, "TRANSP:TRANSPARENT");
            linha(ics, "BEGIN:VALARM");
            linha(ics, "ACTION:DISPLAY");
            linha(ics, "DESCRIPTION:" + escapar(evento.titulo()));
            linha(ics, "TRIGGER;RELATED=START:" + AVISO);
            linha(ics, "END:VALARM");
            linha(ics, "END:VEVENT");
        }
        linha(ics, "END:VCALENDAR");
        return ics.toString();
    }

    /**
     * Escapa o texto de uma propriedade (RFC 5545, 3.3.11). Quebras de linha viram {@code \n}; os
     * outros caracteres de controle saem, porque nenhum calendário os mostra e alguns recusam o arquivo.
     */
    static String escapar(String texto) {
        StringBuilder escapado = new StringBuilder(texto.length());
        String normalizado = texto.replace("\r\n", "\n").replace('\r', '\n');
        for (int i = 0; i < normalizado.length(); i++) {
            char c = normalizado.charAt(i);
            switch (c) {
                case '\\' -> escapado.append("\\\\");
                case ';' -> escapado.append("\\;");
                case ',' -> escapado.append("\\,");
                case '\n' -> escapado.append("\\n");
                default -> {
                    if (!Character.isISOControl(c)) {
                        escapado.append(c);
                    }
                }
            }
        }
        return escapado.toString();
    }

    /** Acrescenta uma linha, dobrada em {@value #BYTES_POR_LINHA} bytes, com o CRLF no fim. */
    private static void linha(StringBuilder ics, String conteudo) {
        int bytesNaLinha = 0;
        int i = 0;
        while (i < conteudo.length()) {
            int codigo = conteudo.codePointAt(i);
            int tamanho = Character.charCount(codigo);
            int bytes = conteudo.substring(i, i + tamanho).getBytes(StandardCharsets.UTF_8).length;
            if (bytesNaLinha + bytes > BYTES_POR_LINHA) {
                ics.append(FIM_DE_LINHA).append(' ');
                bytesNaLinha = 1; // o espaço do começo conta nos 75 bytes
            }
            ics.appendCodePoint(codigo);
            bytesNaLinha += bytes;
            i += tamanho;
        }
        ics.append(FIM_DE_LINHA);
    }
}
