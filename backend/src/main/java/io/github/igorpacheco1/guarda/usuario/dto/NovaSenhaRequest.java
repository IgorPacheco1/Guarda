package io.github.igorpacheco1.guarda.usuario.dto;

import io.github.igorpacheco1.guarda.shared.TamanhoMaximoEmBytes;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Corpo do {@code POST /api/v1/auth/nova-senha}. A senha segue a mesma regra do cadastro. O
 * {@code toString} é sobrescrito para nem ela nem o token irem parar num log.
 */
public record NovaSenhaRequest(

        @Schema(description = "O token do link que chegou no e-mail (a parte depois do #).",
                example = "Zk3vXo0T1c9bq5mYw7RrLh2sUeJd8aFgKpNiQtVxB4M")
        @NotBlank(message = "O token é obrigatório.")
        @Size(max = 100, message = "O token é grande demais.")
        String token,

        @Schema(description = "Nova senha, de 8 caracteres a 72 bytes.",
                example = "outra senha bem longa", format = "password")
        @NotBlank(message = "A nova senha é obrigatória.")
        @Size(min = 8, message = "A senha deve ter no mínimo 8 caracteres.")
        @TamanhoMaximoEmBytes(value = 72, message = "A senha é grande demais (no máximo 72 bytes; "
                + "letras com acento ocupam 2).")
        String novaSenha
) {

    /** Nunca mostra o token nem a senha. */
    @Override
    public String toString() {
        return "NovaSenhaRequest[token=***, novaSenha=***]";
    }
}
