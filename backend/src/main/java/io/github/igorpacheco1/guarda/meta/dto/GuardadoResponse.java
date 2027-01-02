package io.github.igorpacheco1.guarda.meta.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** Quanto a pessoa guardou num período, para o Mês (#443). Não faz parte do saldo. */
public record GuardadoResponse(
        @Schema(requiredMode = REQUIRED, example = "2027-01-01") LocalDate de,
        @Schema(requiredMode = REQUIRED, example = "2027-01-31") LocalDate ate,
        @Schema(requiredMode = REQUIRED, description = "O que entrou nas metas menos o que saiu. Negativo se ela retirou "
                + "mais do que guardou.", example = "300.00") BigDecimal guardado,
        @Schema(requiredMode = REQUIRED, description = "Se a pessoa tem alguma meta: sem nenhuma, o Mês não mostra nada.",
                example = "true") boolean temMetas
) {
}
