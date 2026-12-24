package io.github.igorpacheco1.guarda.usuario;

import java.util.UUID;

/**
 * O que sobrou de um cadastro, para decidir qual e-mail mandar. Nunca sai na API.
 *
 * @param email      já normalizado
 * @param confirmada já existia uma conta confirmada com este e-mail, e nada nela mudou
 */
public record ContaCadastrada(UUID id, String email, boolean confirmada) {
}
