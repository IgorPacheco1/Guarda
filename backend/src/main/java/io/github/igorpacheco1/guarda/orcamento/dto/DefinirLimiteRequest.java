package io.github.igorpacheco1.guarda.orcamento.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;

/** Corpo do {@code PUT /api/v1/orcamento/{mes}/categorias/{categoriaId}} (#439). */
public record DefinirLimiteRequest(

        @Schema(description = "Quanto a pessoa quer gastar por mês, sempre positivo, com até 2 casas decimais.",
                example = "600.00")
        @NotNull(message = "O limite é obrigatório.")
        @Positive(message = "O limite deve ser maior que zero.")
        @Digits(integer = 17, fraction = 2,
                message = "O limite deve ter no máximo 2 casas decimais e 17 dígitos antes da vírgula.")
        BigDecimal valor
) {
}
