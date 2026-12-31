package io.github.igorpacheco1.guarda.cartao.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

/** Corpo do {@code PUT /api/v1/cartoes/{id}/faturas/{mes}/pagamento} (#405). */
public record PagarFaturaRequest(

        @Schema(description = "O dia em que a fatura foi paga (AAAA-MM-DD), até hoje.", example = "2027-01-05")
        @NotNull(message = "O dia do pagamento é obrigatório.")
        LocalDate pagaEm
) {
}
