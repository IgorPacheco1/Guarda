package io.github.igorpacheco1.guarda.importacao.dto;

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

/**
 * Um lançamento revisado na prévia, para salvar (#276). As mesmas regras de um lançamento comum
 * ({@code CriarTransacaoRequest}), mais o id externo que a prévia devolveu.
 */
public record LancamentoImportadoRequest(

        @Schema(description = "Sempre positivo, com até 2 casas decimais.", example = "187.35")
        @NotNull(message = "O valor é obrigatório.")
        @Positive(message = "O valor deve ser maior que zero.")
        @Digits(integer = 17, fraction = 2,
                message = "O valor deve ter no máximo 2 casas decimais e 17 dígitos antes da vírgula.")
        BigDecimal valor,

        @Schema(description = "Dia do lançamento (AAAA-MM-DD).", example = "2026-11-20")
        @NotNull(message = "A data é obrigatória.")
        LocalDate data,

        @Schema(description = "Opcional. Até 255 caracteres; em branco vira null.", example = "MERCADO SAO JOAO")
        @Size(max = 255, message = "A descrição deve ter no máximo 255 caracteres.")
        String descricao,

        @Schema(description = "A categoria escolhida na revisão.", example = "3f2b8c1e-7a4d-4c1b-9e2a-5d6f7a8b9c0d")
        @NotNull(message = "A categoria é obrigatória.")
        UUID categoriaId,

        @Schema(description = "Opcional: o idExterno que a prévia devolveu, sem mudar. Reconhece o "
                + "lançamento numa reimportação.")
        @Pattern(regexp = "[0-9a-f]{64}", message = "O id externo deve ser o que a prévia devolveu.")
        String idExterno,

        @Schema(description = "Só numa fatura: qual parcela é. Sem ela, à vista.", example = "2")
        @Min(value = 1, message = "A parcela deve ser de 1 a 24.")
        @Max(value = 24, message = "A parcela deve ser de 1 a 24.")
        Integer parcela,

        @Schema(description = "Só numa fatura: em quantas vezes foi a compra.", example = "10")
        @Min(value = 1, message = "As parcelas devem ser de 1 a 24.")
        @Max(value = 24, message = "As parcelas devem ser de 1 a 24.")
        Integer totalDeParcelas,

        @Schema(description = "Só numa fatura: um lançamento que já existe, fora do cartão, para levar a ele em vez de "
                + "criar outro. Mantém o valor, a data e a descrição; a categoria pode mudar.")
        UUID lancamentoId
) {
}
