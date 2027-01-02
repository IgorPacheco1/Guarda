package io.github.igorpacheco1.guarda.meta.dto;

import io.github.igorpacheco1.guarda.meta.TipoDeMovimento;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Corpo do {@code POST /api/v1/metas/{id}/movimentos} (#443): guardar ou retirar. */
public record MovimentoRequest(

        @Schema(description = "Id (UUID) gerado no aparelho. Reenviar o mesmo id não guarda duas vezes, e é com ele "
                + "que se desfaz.", example = "9b1d4e2a-6c3f-4a8b-b7d5-1e2f3a4b5c6d")
        @NotNull(message = "O id do movimento é obrigatório.")
        UUID id,

        @Schema(description = "`GUARDAR` ou `RETIRAR`.", example = "GUARDAR")
        @NotNull(message = "Diga se é para guardar ou retirar.")
        TipoDeMovimento tipo,

        @Schema(description = "Sempre positivo, com até 2 casas decimais. Ao retirar, no máximo o que está guardado.",
                example = "300.00")
        @NotNull(message = "O valor é obrigatório.")
        @Positive(message = "O valor deve ser maior que zero.")
        @Digits(integer = 17, fraction = 2,
                message = "O valor deve ter no máximo 2 casas decimais e 17 dígitos antes da vírgula.")
        BigDecimal valor,

        @Schema(description = "O dia (AAAA-MM-DD), até hoje.", example = "2027-01-10")
        @NotNull(message = "A data é obrigatória.")
        LocalDate data
) {
}
