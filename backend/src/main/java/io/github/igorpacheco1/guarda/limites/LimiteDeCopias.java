package io.github.igorpacheco1.guarda.limites;

import java.time.Clock;

/**
 * Limite de cópias para usar sem internet por pessoa (#333, ADR-0041). Cada cópia traz 12 meses de
 * dados de uma vez, então custa mais que uma requisição comum; o app só precisa de uma de tempos em
 * tempos. Aplicado pelo {@code CopiaOfflineService}.
 */
public class LimiteDeCopias extends JanelaDeContagem {

    public LimiteDeCopias(LimitesProperties limites, Clock clock) {
        super(limites.maxCopias(), limites.janelaDasCopias(), clock);
    }
}
