package io.github.igorpacheco1.guarda.meta.dto;

import io.github.igorpacheco1.guarda.meta.MetaMovimento;
import io.github.igorpacheco1.guarda.meta.TipoDeMovimento;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** Uma vez que a pessoa guardou ou retirou (#443). */
public record MovimentoResponse(
        @Schema(requiredMode = REQUIRED, example = "9b1d4e2a-6c3f-4a8b-b7d5-1e2f3a4b5c6d") UUID id,
        @Schema(requiredMode = REQUIRED, example = "GUARDAR") TipoDeMovimento tipo,
        @Schema(requiredMode = REQUIRED, description = "Sempre positivo: o `tipo` diz se entrou ou saiu.",
                example = "300.00") BigDecimal valor,
        @Schema(requiredMode = REQUIRED, example = "2027-01-10") LocalDate data
) {

    public static MovimentoResponse de(MetaMovimento movimento) {
        return new MovimentoResponse(movimento.getId(), movimento.getTipo(), movimento.getValor(),
                movimento.getData());
    }
}
