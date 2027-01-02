package io.github.igorpacheco1.guarda.meta;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 404: a meta não tem um movimento com o id pedido. */
public class MovimentoNaoEncontradoException extends ErrorResponseException {

    public MovimentoNaoEncontradoException() {
        super(HttpStatus.NOT_FOUND);
        setTitle("Movimento não encontrado");
        setDetail("Não existe movimento com o id informado nesta meta.");
    }
}
