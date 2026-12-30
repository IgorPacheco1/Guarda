package io.github.igorpacheco1.guarda.conta.dto;

import io.github.igorpacheco1.guarda.conta.Repeticao;
import io.github.igorpacheco1.guarda.conta.SituacaoDoVencimento;
import io.github.igorpacheco1.guarda.transacao.dto.TransacaoResponse.CategoriaResumo;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/**
 * Um vencimento calculado de uma conta (#302): a base da lista de contas, do calendário do app e do
 * cartão "Próximas contas" do Mês.
 */
public record VencimentoResponse(
        @Schema(requiredMode = REQUIRED) UUID contaId,
        @Schema(requiredMode = REQUIRED, example = "Internet") String descricao,
        @Schema(requiredMode = REQUIRED, description = "O valor previsto da conta.", example = "99.90") BigDecimal valor,
        @Schema(requiredMode = REQUIRED, example = "2026-12-07") LocalDate vencimento,
        @Schema(requiredMode = REQUIRED, example = "MENSAL") Repeticao repeticao,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "Só na conta que tem fim (PARCELADA, ou "
                + "MENSAL com `meses`): a posição deste vencimento.", example = "3") Integer parcela,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "Só na conta que tem fim: quantos "
                + "vencimentos ela tem ao todo.", example = "10") Integer parcelas,
        @Schema(requiredMode = REQUIRED, example = "EM_ABERTO") SituacaoDoVencimento situacao,
        @Schema(requiredMode = REQUIRED) CategoriaResumo categoria,
        @Schema(requiredMode = REQUIRED, nullable = true, description = "Só quando PAGA: o lançamento que o "
                + "pagamento gerou.") Pagamento pagamento
) {

    /** O lançamento de um vencimento pago: o valor e a data de verdade, que podem ser outros. */
    public record Pagamento(
            @Schema(requiredMode = REQUIRED) UUID transacaoId,
            @Schema(requiredMode = REQUIRED, example = "104.37") BigDecimal valor,
            @Schema(requiredMode = REQUIRED, example = "2026-12-07") LocalDate data
    ) {
    }
}
