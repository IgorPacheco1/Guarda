package io.github.igorpacheco1.guarda.cartao.dto;

import io.github.igorpacheco1.guarda.cartao.SituacaoDaFatura;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** Uma fatura entre as contas do período, com o que a lista precisa do cartão (#409). */
public record FaturaDoPeriodo(
        @Schema(requiredMode = REQUIRED) UUID cartaoId,
        @Schema(requiredMode = REQUIRED, example = "Roxinho") String apelido,
        @Schema(requiredMode = REQUIRED, example = "roxo") String cor,
        @Schema(requiredMode = REQUIRED, description = "O mês do vencimento.", example = "2027-01") String mes,
        @Schema(requiredMode = REQUIRED, example = "2027-01-05") LocalDate vencimento,
        @Schema(requiredMode = REQUIRED, description = "Despesas menos estornos, sempre maior que zero.",
                example = "570.20") BigDecimal total,
        @Schema(requiredMode = REQUIRED, example = "FECHADA") SituacaoDaFatura situacao,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "O dia do pagamento; null se não foi paga.",
                example = "2027-01-04") LocalDate pagaEm
) {
}
