package io.github.igorpacheco1.guarda.shared;

import java.time.YearMonth;

/**
 * Lê o mês que vem no endereço do pedido ("2027-01"). Um texto fora do formato vira um 400 no campo
 * {@code mes}, com a mensagem de quem chamou.
 */
public final class MesDoPedido {

    /** AAAA-MM, de 2000 a 2099: fora disso é erro de digitação. */
    private static final String FORMATO = "20\\d{2}-(0[1-9]|1[0-2])";

    private MesDoPedido() {
    }

    public static YearMonth ler(String mes, String mensagem) {
        if (!mes.matches(FORMATO)) {
            throw new CampoInvalidoException("mes", mensagem);
        }
        return YearMonth.parse(mes);
    }
}
