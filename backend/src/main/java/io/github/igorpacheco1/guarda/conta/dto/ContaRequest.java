package io.github.igorpacheco1.guarda.conta.dto;

import io.github.igorpacheco1.guarda.conta.Repeticao;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Corpo do {@code POST} e do {@code PUT} de {@code /api/v1/contas} (#302). As regras que dependem
 * de mais de um campo (parcelas só na parcelada, meses só na de todo mês) ou de hoje (o primeiro
 * vencimento) ficam no {@code ContaService}.
 */
public record ContaRequest(

        @Schema(description = "Até 255 caracteres. Identifica a conta na lista.", example = "Aluguel")
        @NotBlank(message = "A descrição é obrigatória.")
        @Size(max = 255, message = "A descrição deve ter no máximo 255 caracteres.")
        String descricao,

        @Schema(description = "O valor previsto, sempre positivo, com até 2 casas decimais. Ao pagar, "
                + "a pessoa confirma o valor de verdade.", example = "1200.00")
        @NotNull(message = "O valor é obrigatório.")
        @Positive(message = "O valor deve ser maior que zero.")
        @Digits(integer = 17, fraction = 2,
                message = "O valor deve ter no máximo 2 casas decimais e 17 dígitos antes da vírgula.")
        BigDecimal valor,

        @Schema(description = "Id de uma categoria. O tipo dela diz se a conta é a pagar (DESPESA) ou a "
                + "receber (RECEITA).", example = "3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d")
        @NotNull(message = "A categoria é obrigatória.")
        UUID categoriaId,

        @Schema(description = "O primeiro vencimento (AAAA-MM-DD). Os próximos saem da repetição.",
                example = "2026-12-05")
        @NotNull(message = "O vencimento é obrigatório.")
        LocalDate primeiroVencimento,

        @Schema(description = "Como a conta se repete.", example = "MENSAL")
        @NotNull(message = "A repetição é obrigatória.")
        Repeticao repeticao,

        @Schema(description = "Só na PARCELADA: em quantas vezes, de 2 a 120. Nas outras, não envie.",
                example = "10")
        Integer parcelas,

        @Schema(description = "Só na MENSAL, e opcional: por quantos meses, de 2 a 120. Sem ele, a conta não "
                + "tem data para acabar. Nas outras, não envie.", example = "12")
        Integer meses
) {
}
