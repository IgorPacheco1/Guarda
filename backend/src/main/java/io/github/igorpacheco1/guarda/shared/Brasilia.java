package io.github.igorpacheco1.guarda.shared;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * O dia de Brasília, que é o "hoje" das pessoas que usam o app.
 *
 * <p>O relógio da aplicação é em UTC ({@code RelogioConfiguration}): das 21h à meia-noite em Brasília, lá já
 * é amanhã. Quem compara datas com hoje usa {@link #hoje}, e não {@code LocalDate.now(clock)}; senão, uma
 * conta que vence hoje apareceria como atrasada à noite (#413).
 */
public final class Brasilia {

    public static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

    private Brasilia() {
    }

    public static LocalDate hoje(Clock clock) {
        return LocalDate.now(clock.withZone(FUSO));
    }
}
