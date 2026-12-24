package io.github.igorpacheco1.guarda.limites;

import java.time.Clock;

/**
 * Limite de pedidos de "esqueci a senha" por IP (#365, ADR-0043). O limite por endereço já existe
 * ({@link LimiteDeEmails}); este impede que uma rede só dispare e-mails para muitas pessoas. Aplicado
 * pelo {@code RecuperacaoDeSenhaService}.
 */
public class LimiteDePedidosDeSenha extends JanelaDeContagem {

    public LimiteDePedidosDeSenha(LimitesProperties limites, Clock clock) {
        super(limites.maxPedidosDeSenha(), limites.janelaDosPedidosDeSenha(), clock);
    }
}
