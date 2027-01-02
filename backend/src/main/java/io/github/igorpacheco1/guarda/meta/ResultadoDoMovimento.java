package io.github.igorpacheco1.guarda.meta;

import io.github.igorpacheco1.guarda.meta.dto.MetaResponse;

/** A meta depois do movimento e se ele foi gravado agora ({@code false}: era um reenvio). */
public record ResultadoDoMovimento(MetaResponse meta, boolean gravado) {
}
