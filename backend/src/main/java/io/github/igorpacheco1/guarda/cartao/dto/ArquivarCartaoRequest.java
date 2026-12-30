package io.github.igorpacheco1.guarda.cartao.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** Corpo do {@code PUT /api/v1/cartoes/{id}/arquivado} (#403). */
public record ArquivarCartaoRequest(

        @Schema(description = "`true` arquiva; `false` traz o cartão de volta.", example = "true")
        @NotNull(message = "Diga se o cartão fica arquivado.")
        Boolean arquivado
) {
}
