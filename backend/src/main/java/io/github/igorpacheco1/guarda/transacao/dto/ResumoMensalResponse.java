package io.github.igorpacheco1.guarda.transacao.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/**
 * Resposta do {@code GET /api/v1/resumo/mensal} (#398): receitas, despesas e saldo de cada mês, para
 * a Visão geral. Todos os campos vêm sempre (obrigatórios no OpenAPI, #77).
 *
 * <p>Os totais do período vêm prontos, iguais aos do {@code /saldo}, para o app não fazer conta com
 * dinheiro.
 *
 * @param de       primeiro dia somado (incluído); sem {@code de} no pedido, é o escolhido pela API
 * @param ate      último dia somado (incluído)
 * @param receitas soma das receitas do período
 * @param despesas soma das despesas do período
 * @param saldo    receitas menos despesas
 * @param meses    um item por mês, do primeiro ao último, em ordem; mês sem lançamento vem com zero
 */
public record ResumoMensalResponse(
        @Schema(requiredMode = REQUIRED, example = "2026-07-01") LocalDate de,
        @Schema(requiredMode = REQUIRED, example = "2026-12-31") LocalDate ate,
        @Schema(requiredMode = REQUIRED, example = "19200.00") BigDecimal receitas,
        @Schema(requiredMode = REQUIRED, example = "14300.00") BigDecimal despesas,
        @Schema(requiredMode = REQUIRED, example = "4900.00") BigDecimal saldo,
        @Schema(requiredMode = REQUIRED) List<TotalDoMes> meses
) {

    /** Os totais de um mês. */
    public record TotalDoMes(
            @Schema(requiredMode = REQUIRED, description = "O mês, no formato AAAA-MM.", example = "2026-11")
            String mes,
            @Schema(requiredMode = REQUIRED, example = "3200.00") BigDecimal receitas,
            @Schema(requiredMode = REQUIRED, example = "1300.00") BigDecimal despesas,
            @Schema(requiredMode = REQUIRED, example = "1900.00") BigDecimal saldo
    ) {
    }
}
