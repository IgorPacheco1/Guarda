package io.github.igorpacheco1.guarda.importacao.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** O resultado da importação (#276), para a tela de conclusão. */
public record ImportacaoConcluidaResponse(
        @Schema(requiredMode = REQUIRED, description = "Quantos lançamentos foram salvos.", example = "4") int salvos,
        @Schema(requiredMode = REQUIRED,
                description = "Quantos foram ignorados porque o mesmo lançamento do banco já tinha sido importado.",
                example = "0") int ignorados,
        @Schema(requiredMode = REQUIRED, description = "Quantos já estavam no app e passaram para o cartão da fatura. Não "
                + "entram em `salvos` nem nas somas.", example = "0") int levadosParaOCartao,
        @Schema(requiredMode = REQUIRED, description = "Soma das receitas salvas.", example = "300.00") BigDecimal receitas,
        @Schema(requiredMode = REQUIRED, description = "Soma das despesas salvas.", example = "248.65") BigDecimal despesas
) {
}
