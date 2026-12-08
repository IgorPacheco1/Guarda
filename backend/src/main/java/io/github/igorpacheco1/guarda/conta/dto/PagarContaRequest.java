package io.github.igorpacheco1.guarda.conta.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Corpo do {@code POST /api/v1/contas/{id}/pagamentos} (#303): qual vencimento foi pago (ou
 * recebido), com o valor e a data de verdade. Os dois podem ser diferentes do previsto (uma conta de
 * luz que veio mais alta, um aluguel pago dois dias depois); o previsto continua na conta.
 */
public record PagarContaRequest(

        @Schema(description = "O vencimento que está sendo pago (AAAA-MM-DD), como `GET /contas/vencimentos` "
                + "devolve.", example = "2026-12-10")
        @NotNull(message = "O vencimento é obrigatório.")
        LocalDate vencimento,

        @Schema(description = "O valor pago ou recebido, sempre positivo, com até 2 casas decimais.",
                example = "99.90")
        @NotNull(message = "O valor é obrigatório.")
        @Positive(message = "O valor deve ser maior que zero.")
        @Digits(integer = 17, fraction = 2,
                message = "O valor deve ter no máximo 2 casas decimais e 17 dígitos antes da vírgula.")
        BigDecimal valor,

        @Schema(description = "O dia em que foi pago ou recebido (AAAA-MM-DD). É a data do lançamento.",
                example = "2026-12-08")
        @NotNull(message = "A data é obrigatória.")
        LocalDate data
) {
}
