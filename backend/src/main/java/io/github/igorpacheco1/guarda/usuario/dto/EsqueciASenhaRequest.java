package io.github.igorpacheco1.guarda.usuario.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Corpo do {@code POST /api/v1/auth/esqueci-a-senha}. */
public record EsqueciASenhaRequest(

        @Schema(description = "E-mail da conta.", example = "ana@email.com")
        @NotBlank(message = "O e-mail é obrigatório.")
        @Email(message = "Informe um e-mail válido.")
        @Size(max = 254, message = "O e-mail deve ter no máximo 254 caracteres.")
        String email
) {

    /** Espaços nas pontas (autocompletar do celular) não contam. */
    public EsqueciASenhaRequest {
        email = (email == null) ? null : email.strip();
    }
}
