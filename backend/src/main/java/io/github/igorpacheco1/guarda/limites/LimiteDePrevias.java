package io.github.igorpacheco1.guarda.limites;

import java.time.Clock;

/**
 * Limite de prévias de importação por pessoa (#275, ADR-0038). Cada prévia lê um extrato inteiro,
 * então custa mais que uma requisição comum. Aplicado pelo {@code ImportacaoService}.
 */
public class LimiteDePrevias extends JanelaDeContagem {

    public LimiteDePrevias(LimitesProperties limites, Clock clock) {
        super(limites.maxPrevias(), limites.janelaDasPrevias(), clock);
    }
}
