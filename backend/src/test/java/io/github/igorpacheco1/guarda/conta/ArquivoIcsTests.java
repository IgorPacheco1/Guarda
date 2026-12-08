package io.github.igorpacheco1.guarda.conta;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** As regras do formato iCalendar no {@link ArquivoIcs} (#304): escapes, dobra das linhas e estrutura. */
class ArquivoIcsTests {

    private static final Instant AGORA = Instant.parse("2026-12-07T12:00:00Z");

    private static ArquivoIcs.Evento evento(String titulo, String descricao) {
        return new ArquivoIcs.Evento("conta-1@guarda", LocalDate.of(2026, 12, 10), titulo, descricao,
                "FREQ=MONTHLY", List.of(LocalDate.of(2027, 1, 10)));
    }

    @Test
    void escapaBarraPontoEVirgulaVirgulaEQuebraDeLinha() {
        assertThat(ArquivoIcs.escapar("a\\b;c,d\ne\r\nf\rg")).isEqualTo("a\\\\b\\;c\\,d\\ne\\nf\\ng");
    }

    @Test
    void tiraOsOutrosCaracteresDeControle() {
        assertThat(ArquivoIcs.escapar("Luz\u0000\u0007\u001b fim\t")).isEqualTo("Luz fim");
    }

    @Test
    void geraOEventoDeDiaInteiroComRepeticaoExcecaoEAviso() {
        String ics = ArquivoIcs.gerar("Minhas contas", AGORA, List.of(evento("Pagar Internet · R$ 99,90", "Categoria: Moradia")));

        List<String> linhas = LeitorDeIcs.linhas(ics);
        assertThat(linhas).contains("X-WR-CALNAME:Minhas contas", "PRODID:-//Guarda//Contas//PT-BR", "METHOD:PUBLISH");
        List<String> evento = LeitorDeIcs.eventos(ics).getFirst();
        assertThat(evento).containsSubsequence(
                "UID:conta-1@guarda",
                "DTSTAMP:20261207T120000Z",
                "DTSTART;VALUE=DATE:20261210",
                "DTEND;VALUE=DATE:20261211",
                "RRULE:FREQ=MONTHLY",
                "EXDATE;VALUE=DATE:20270110",
                "SUMMARY:Pagar Internet · R$ 99\\,90",
                "DESCRIPTION:Categoria: Moradia",
                "BEGIN:VALARM",
                "ACTION:DISPLAY",
                "TRIGGER;RELATED=START:-PT15H",
                "END:VALARM");
    }

    @Test
    void semDescricaoNaoTemALinha() {
        List<String> evento = LeitorDeIcs.eventos(ArquivoIcs.gerar("C", AGORA, List.of(evento("Pagar Luz", null)))).getFirst();

        assertThat(evento.stream().filter(l -> l.startsWith("DESCRIPTION:"))).hasSize(1); // só a do aviso
    }

    @Test
    void dobraLinhasLongasSemCortarAcentoEDesdobraIgual() {
        String titulo = "Pagar 🧾 " + "ção é ü ".repeat(30);
        String ics = ArquivoIcs.gerar("C", AGORA, List.of(evento(titulo, null)));

        // O leitor confere os 75 bytes por linha; aqui, que o texto volta inteiro, acentos incluídos.
        assertThat(LeitorDeIcs.valor(LeitorDeIcs.eventos(ics).getFirst(), "SUMMARY")).isEqualTo(titulo);
        // Cada linha física, sozinha, é texto válido: a dobra nunca cai no meio de um caractere.
        for (String fisica : ics.split("\r\n")) {
            assertThat(StandardCharsets.UTF_8.newEncoder().canEncode(fisica)).isTrue();
        }
        assertThat(ics.split("\r\n").length).isGreaterThan(LeitorDeIcs.linhas(ics).size());
    }

    @Test
    void semEventosAindaEhUmCalendarioValido() {
        assertThat(LeitorDeIcs.eventos(ArquivoIcs.gerar("C", AGORA, List.of()))).isEmpty();
    }
}
