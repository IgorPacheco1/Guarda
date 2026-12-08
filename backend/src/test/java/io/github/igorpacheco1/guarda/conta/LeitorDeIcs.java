package io.github.igorpacheco1.guarda.conta;

import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Lê um {@code .ics} nos testes conferindo as regras do formato (RFC 5545) que os calendários
 * cobram, sem biblioteca: CRLF em toda linha, no máximo 75 bytes por linha, continuação começando com
 * espaço e BEGIN/END fechando na ordem. Devolve as linhas "desdobradas".
 */
final class LeitorDeIcs {

    private LeitorDeIcs() {
    }

    static List<String> linhas(String ics) {
        assertThat(ics).endsWith("\r\n");
        assertThat(ics.replace("\r\n", "")).as("sem \\r ou \\n soltos").doesNotContain("\r").doesNotContain("\n");
        List<String> fisicas = List.of(ics.substring(0, ics.length() - 2).split("\r\n", -1));
        List<String> linhas = new ArrayList<>();
        for (String fisica : fisicas) {
            assertThat(fisica.getBytes(StandardCharsets.UTF_8).length).as("bytes da linha: " + fisica).isLessThanOrEqualTo(75);
            if (fisica.startsWith(" ")) {
                assertThat(linhas).as("continuação sem linha antes").isNotEmpty();
                linhas.set(linhas.size() - 1, linhas.getLast() + fisica.substring(1));
            } else {
                linhas.add(fisica);
            }
        }
        Deque<String> abertos = new ArrayDeque<>();
        for (String linha : linhas) {
            if (linha.startsWith("BEGIN:")) {
                abertos.push(linha.substring(6));
            } else if (linha.startsWith("END:")) {
                assertThat(abertos).as("END sem BEGIN: " + linha).isNotEmpty();
                assertThat(abertos.pop()).isEqualTo(linha.substring(4));
            }
        }
        assertThat(abertos).as("BEGIN sem END").isEmpty();
        assertThat(linhas.getFirst()).isEqualTo("BEGIN:VCALENDAR");
        assertThat(linhas).contains("VERSION:2.0");
        return linhas;
    }

    /** Os eventos, cada um com as linhas dele (sem o BEGIN e o END do VEVENT). */
    static List<List<String>> eventos(String ics) {
        List<List<String>> eventos = new ArrayList<>();
        List<String> atual = null;
        for (String linha : linhas(ics)) {
            if (linha.equals("BEGIN:VEVENT")) {
                atual = new ArrayList<>();
            } else if (linha.equals("END:VEVENT")) {
                eventos.add(atual);
                atual = null;
            } else if (atual != null) {
                atual.add(linha);
            }
        }
        return eventos;
    }

    /** O valor da primeira propriedade com o nome (com os parâmetros, se tiver: "DTSTART;VALUE=DATE"). */
    static String valor(List<String> linhas, String nome) {
        return linhas.stream().filter(l -> l.startsWith(nome + ":")).findFirst()
                .map(l -> l.substring(nome.length() + 1)).orElse(null);
    }
}
