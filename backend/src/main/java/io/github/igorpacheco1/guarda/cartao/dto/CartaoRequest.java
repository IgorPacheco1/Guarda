package io.github.igorpacheco1.guarda.cartao.dto;

import io.github.igorpacheco1.guarda.categoria.AparenciaDaCategoria;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * Corpo do {@code POST} e do {@code PUT} de {@code /api/v1/cartoes} (#403). Não há campo para o número,
 * a validade ou o código do cartão (ADR-0045), e o {@code CartaoService} recusa um número no apelido.
 */
public record CartaoRequest(

        @Schema(description = "Como a pessoa chama o cartão, até 50 caracteres. Um número de cartão é recusado.",
                example = "Roxinho")
        @NotBlank(message = "O apelido é obrigatório.")
        @Size(max = 50, message = "O apelido deve ter no máximo 50 caracteres.")
        String apelido,

        @Schema(description = "Nome da cor (uma das 12 do app, ADR-0031).", example = "roxo")
        @NotNull(message = "A cor é obrigatória.")
        @Pattern(regexp = AparenciaDaCategoria.CORES, message = "Cor inválida: use uma das 12 cores do app.")
        String cor,

        @Schema(description = "O dia em que a fatura fecha, de 1 a 31. Num mês mais curto, vale o último dia.",
                example = "28")
        @NotNull(message = "O dia do fechamento é obrigatório.")
        @Min(value = 1, message = "O dia do fechamento deve ser de 1 a 31.")
        @Max(value = 31, message = "O dia do fechamento deve ser de 1 a 31.")
        Integer diaFechamento,

        @Schema(description = "O dia em que a fatura vence, de 1 a 31. Num mês mais curto, vale o último dia.",
                example = "5")
        @NotNull(message = "O dia do vencimento é obrigatório.")
        @Min(value = 1, message = "O dia do vencimento deve ser de 1 a 31.")
        @Max(value = 31, message = "O dia do vencimento deve ser de 1 a 31.")
        Integer diaVencimento,

        @Schema(description = "Opcional: o limite do cartão, sempre positivo, com até 2 casas decimais. Só informa.",
                example = "3000.00")
        @Positive(message = "O limite deve ser maior que zero.")
        @Digits(integer = 17, fraction = 2,
                message = "O limite deve ter no máximo 2 casas decimais e 17 dígitos antes da vírgula.")
        BigDecimal limite,

        @Schema(description = "Se a fatura aparece junto das próximas contas do Mês.", example = "true")
        @NotNull(message = "Diga se a fatura aparece nas próximas contas.")
        Boolean nasProximasContas
) {
}
