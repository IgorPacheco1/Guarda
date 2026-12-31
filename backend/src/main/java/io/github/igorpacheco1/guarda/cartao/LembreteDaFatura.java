package io.github.igorpacheco1.guarda.cartao;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * O vencimento mensal de um cartão, para o calendário do aparelho (#409).
 *
 * @param diaVencimento     o dia do cartão, de 1 a 31: o próximo vencimento pode cair antes dele num mês curto
 * @param proximoVencimento o primeiro de hoje em diante que não foi pago
 * @param pagosDepois       vencimentos seguintes já pagos, que o calendário pula
 */
public record LembreteDaFatura(UUID cartaoId, String apelido, int diaVencimento, LocalDate proximoVencimento,
                               List<LocalDate> pagosDepois) {
}
