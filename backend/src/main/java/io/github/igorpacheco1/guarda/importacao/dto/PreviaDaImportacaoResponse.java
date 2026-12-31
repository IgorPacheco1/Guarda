package io.github.igorpacheco1.guarda.importacao.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.LocalDate;
import java.util.List;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** A prévia de um extrato (#275, ADR-0038): nada foi gravado ainda. */
public record PreviaDaImportacaoResponse(
        @Schema(requiredMode = REQUIRED, description = "De onde veio o extrato.", example = "Nubank, conta") String origem,
        @Schema(requiredMode = REQUIRED, description = "Data do lançamento mais antigo.", example = "2026-11-01") LocalDate de,
        @Schema(requiredMode = REQUIRED, description = "Data do lançamento mais recente.", example = "2026-11-24") LocalDate ate,
        @Schema(requiredMode = REQUIRED, description = "true: o próprio arquivo diz que é a fatura de um cartão.",
                example = "false") boolean deCartao,
        @Schema(requiredMode = REQUIRED, description = "Os lançamentos, na ordem do extrato.")
        List<LinhaDaPreviaResponse> lancamentos
) {
}
