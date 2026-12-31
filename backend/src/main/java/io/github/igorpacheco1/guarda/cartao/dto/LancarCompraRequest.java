package io.github.igorpacheco1.guarda.cartao.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Corpo do {@code POST /api/v1/cartoes/{id}/compras} (#404, ADR-0045). */
public record LancarCompraRequest(

        @Schema(description = "Opcional. UUID da compra, gerado pelo cliente, para reenviar sem duplicar. É também o id "
                + "do lançamento da primeira parcela. Sem ele, o servidor gera um.",
                example = "9b1d4e2a-6c3f-4a8b-b7d5-1e2f3a4b5c6d")
        UUID id,

        @Schema(description = "O valor total da compra, sempre positivo, com até 2 casas decimais. A API divide nas "
                + "parcelas.", example = "100.00")
        @NotNull(message = "O valor é obrigatório.")
        @Positive(message = "O valor deve ser maior que zero.")
        @Digits(integer = 17, fraction = 2,
                message = "O valor deve ter no máximo 2 casas decimais e 17 dígitos antes da vírgula.")
        BigDecimal valor,

        @Schema(description = "O dia da compra (AAAA-MM-DD). A parcela N cai N-1 meses depois.", example = "2026-12-29")
        @NotNull(message = "A data é obrigatória.")
        LocalDate data,

        @Schema(description = "Opcional. Até 255 caracteres; em branco vira null.", example = "Tênis")
        @Size(max = 255, message = "A descrição deve ter no máximo 255 caracteres.")
        String descricao,

        @Schema(description = "Id de uma categoria. Uma de RECEITA faz da compra um estorno, que abate da fatura e é "
                + "sempre à vista.", example = "3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d")
        @NotNull(message = "A categoria é obrigatória.")
        UUID categoriaId,

        @Schema(description = "Em quantas vezes, de 1 (à vista) a 24.", example = "3")
        @NotNull(message = "Informe em quantas vezes.")
        @Min(value = 1, message = "As parcelas devem ser de 1 a 24.")
        @Max(value = 24, message = "As parcelas devem ser de 1 a 24.")
        Integer parcelas,

        @Schema(description = "Opcional: a fatura da primeira parcela, pelo mês do vencimento (AAAA-MM). Sem ela, a API calcula. Só pode ser a "
                + "que sai do dia do fechamento, a anterior ou a próxima.", example = "2027-02")
        @Pattern(regexp = "\\d{4}-(0[1-9]|1[0-2])", message = "A fatura deve ser um mês no formato AAAA-MM.")
        String fatura
) {
}
