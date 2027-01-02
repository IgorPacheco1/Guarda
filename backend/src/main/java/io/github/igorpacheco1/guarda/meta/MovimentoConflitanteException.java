package io.github.igorpacheco1.guarda.meta;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 409: já existe um movimento com o id enviado, mas com outros dados, ou de outra pessoa. Não diz qual dos dois. */
public class MovimentoConflitanteException extends ErrorResponseException {

    public MovimentoConflitanteException() {
        super(HttpStatus.CONFLICT);
        setTitle("Conflito de identificador");
        setDetail("Já existe um movimento com este id e com dados diferentes.");
    }
}
