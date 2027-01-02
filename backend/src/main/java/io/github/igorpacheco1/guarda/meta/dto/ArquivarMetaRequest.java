package io.github.igorpacheco1.guarda.meta.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** Corpo do {@code PUT /api/v1/metas/{id}/arquivada} (#443). */
public record ArquivarMetaRequest(

        @Schema(description = "`true` arquiva; `false` traz a meta de volta.", example = "true")
        @NotNull(message = "Diga se a meta fica arquivada.")
        Boolean arquivada
) {
}
