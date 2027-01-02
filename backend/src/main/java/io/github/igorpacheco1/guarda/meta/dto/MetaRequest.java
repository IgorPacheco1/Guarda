package io.github.igorpacheco1.guarda.meta.dto;

import io.github.igorpacheco1.guarda.categoria.AparenciaDaCategoria;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/** Corpo do {@code POST} e do {@code PUT} de {@code /api/v1/metas} (#443). Só o nome e o valor são obrigatórios. */
public record MetaRequest(

        @Schema(description = "O que a pessoa quer, até 50 caracteres.", example = "Viagem para a praia")
        @NotBlank(message = "O nome é obrigatório.")
        @Size(max = 50, message = "O nome deve ter no máximo 50 caracteres.")
        String nome,

        @Schema(description = "Quanto ela quer juntar, sempre positivo, com até 2 casas decimais.",
                example = "3000.00")
        @NotNull(message = "O valor é obrigatório.")
        @Positive(message = "O valor deve ser maior que zero.")
        @Digits(integer = 17, fraction = 2,
                message = "O valor deve ter no máximo 2 casas decimais e 17 dígitos antes da vírgula.")
        BigDecimal valor,

        @Schema(description = "Opcional: nome do ícone (lista fechada, ADR-0031). Sem ele, `piggy-bank`.",
                example = "plane")
        @Pattern(regexp = AparenciaDaCategoria.ICONES, message = "Ícone inválido: use um dos ícones do app.")
        String icone,

        @Schema(description = "Opcional: nome da cor (uma das 12 do app, ADR-0031). Sem ela, `azul`.",
                example = "azul")
        @Pattern(regexp = AparenciaDaCategoria.CORES, message = "Cor inválida: use uma das 12 cores do app.")
        String cor,

        @Schema(description = "Opcional: o mês em que ela quer chegar lá (AAAA-MM), do atual em diante. Sem ele, a "
                + "meta não tem prazo.", example = "2027-07")
        @Pattern(regexp = "20\\d{2}-(0[1-9]|1[0-2])", message = "O prazo deve ser um mês no formato AAAA-MM.")
        String prazo
) {
}
