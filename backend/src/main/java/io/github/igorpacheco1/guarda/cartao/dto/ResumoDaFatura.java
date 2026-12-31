package io.github.igorpacheco1.guarda.cartao.dto;

import io.github.igorpacheco1.guarda.cartao.SituacaoDaFatura;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** Uma fatura sem as compras, para a lista de cartões (#405). */
public record ResumoDaFatura(
        @Schema(requiredMode = REQUIRED, description = "O mês do vencimento.", example = "2027-01") String mes,
        @Schema(requiredMode = REQUIRED, example = "2026-12-28") LocalDate fechamento,
        @Schema(requiredMode = REQUIRED, example = "2027-01-05") LocalDate vencimento,
        @Schema(requiredMode = REQUIRED, description = "Despesas menos estornos. Negativo é crédito.",
                example = "570.20") BigDecimal total,
        @Schema(requiredMode = REQUIRED, example = "FECHADA") SituacaoDaFatura situacao
) {
}
