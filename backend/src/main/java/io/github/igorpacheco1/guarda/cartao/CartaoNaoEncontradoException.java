package io.github.igorpacheco1.guarda.cartao;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 404: não existe cartão com o id pedido (ou ele é de outra pessoa, o que dá no mesmo). */
public class CartaoNaoEncontradoException extends ErrorResponseException {

    public CartaoNaoEncontradoException() {
        super(HttpStatus.NOT_FOUND);
        setTitle("Cartão não encontrado");
        setDetail("Não existe cartão com o id informado.");
    }
}
