package io.github.igorpacheco1.guarda.meta;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 404: não existe meta com o id pedido (ou ela é de outra pessoa, o que dá no mesmo). */
public class MetaNaoEncontradaException extends ErrorResponseException {

    public MetaNaoEncontradaException() {
        super(HttpStatus.NOT_FOUND);
        setTitle("Meta não encontrada");
        setDetail("Não existe meta com o id informado.");
    }
}
