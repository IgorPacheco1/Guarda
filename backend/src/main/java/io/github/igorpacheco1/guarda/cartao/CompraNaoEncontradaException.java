package io.github.igorpacheco1.guarda.cartao;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 404: não existe compra com o id pedido (ou ela é de outra pessoa, o que dá no mesmo). */
public class CompraNaoEncontradaException extends ErrorResponseException {

    public CompraNaoEncontradaException() {
        super(HttpStatus.NOT_FOUND);
        setTitle("Compra não encontrada");
        setDetail("Não existe compra no cartão com o id informado.");
    }
}
