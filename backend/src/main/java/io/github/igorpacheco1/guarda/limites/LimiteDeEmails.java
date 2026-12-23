package io.github.igorpacheco1.guarda.limites;

import java.time.Clock;

/**
 * Limite de e-mails para o mesmo endereço (#363, ADR-0043). Sem ele, alguém poderia pedir "esqueci a
 * senha" sem parar e usar o Guardá para encher a caixa de outra pessoa. Aplicado pelo
 * {@code EnvioDeEmails}.
 */
public class LimiteDeEmails extends JanelaDeContagem {

    public LimiteDeEmails(LimitesProperties limites, Clock clock) {
        super(limites.maxEmails(), limites.janelaDosEmails(), clock);
    }
}
