package io.github.igorpacheco1.guarda.usuario.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Corpo do {@code POST /api/v1/auth/confirmar-email}. */
public record ConfirmarEmailRequest(

        @Schema(description = "O token do link que chegou no e-mail (a parte depois do #).",
                example = "Zk3vXo0T1c9bq5mYw7RrLh2sUeJd8aFgKpNiQtVxB4M")
        @NotBlank(message = "O token é obrigatório.")
        @Size(max = 100, message = "O token é grande demais.")
        String token
) {

    /** Nunca mostra o token: quem o tem confirma a conta. */
    @Override
    public String toString() {
        return "ConfirmarEmailRequest[token=***]";
    }
}
