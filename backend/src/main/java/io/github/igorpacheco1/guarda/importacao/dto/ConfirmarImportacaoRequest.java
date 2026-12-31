package io.github.igorpacheco1.guarda.importacao.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/** Corpo do {@code POST /api/v1/importacoes} (#276): os lançamentos que a pessoa deixou marcados. */
public record ConfirmarImportacaoRequest(

        @Schema(description = "De 1 a 1.000 lançamentos.")
        @NotNull(message = "Envie os lançamentos.")
        @Size(min = 1, max = 1000, message = "Envie de 1 a 1.000 lançamentos.")
        List<@NotNull(message = "Lançamento vazio.") @Valid LancamentoImportadoRequest> lancamentos,

        @Schema(description = "O cartão da fatura importada. Sem ele, os lançamentos ficam fora de cartão.")
        UUID cartaoId,

        @Schema(description = "Com o `cartaoId`: o mês do vencimento da fatura (AAAA-MM).", example = "2027-01")
        String fatura
) {
}
