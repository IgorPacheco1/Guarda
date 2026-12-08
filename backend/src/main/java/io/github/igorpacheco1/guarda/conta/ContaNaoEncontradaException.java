package io.github.igorpacheco1.guarda.conta;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 404: não existe conta com o id pedido (ou ela é de outra pessoa, o que dá no mesmo). */
public class ContaNaoEncontradaException extends ErrorResponseException {

    public ContaNaoEncontradaException() {
        super(HttpStatus.NOT_FOUND);
        setTitle("Conta não encontrada");
        setDetail("Não existe conta com o id informado.");
    }
}
