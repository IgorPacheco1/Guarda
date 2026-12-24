package io.github.igorpacheco1.guarda.auth;

import io.swagger.v3.oas.annotations.media.Schema;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

/** O que o app precisa para mostrar a proteção contra robôs (ADR-0044). O campo vem sempre. */
public record VerificacaoResponse(

        @Schema(requiredMode = REQUIRED, nullable = true,
                description = "Chave pública do widget do Turnstile. É null com a verificação desligada: "
                        + "aí não há widget nem cabeçalho.", example = "1x00000000000000000000AA")
        String chaveDoSite
) {
}
