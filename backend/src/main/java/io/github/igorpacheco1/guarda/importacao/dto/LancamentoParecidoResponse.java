package io.github.igorpacheco1.guarda.importacao.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** O lançamento que já existe e se parece com uma linha do extrato ("talvez já lançado", #275). */
public record LancamentoParecidoResponse(
        @Schema(requiredMode = REQUIRED) UUID id,
        @Schema(requiredMode = REQUIRED, example = "2026-11-20") LocalDate data,
        @Schema(requiredMode = REQUIRED, example = "63.10") BigDecimal valor,
        @Schema(description = "Pode faltar: a descrição é opcional.", example = "Feira") String descricao,
        @Schema(requiredMode = REQUIRED, example = "Mercado") String categoria
) {
}
