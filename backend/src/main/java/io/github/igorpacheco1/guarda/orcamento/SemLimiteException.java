package io.github.igorpacheco1.guarda.orcamento;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 404: a pessoa quis tirar o limite de uma categoria que não tem limite naquele mês. */
public class SemLimiteException extends ErrorResponseException {

    public SemLimiteException() {
        super(HttpStatus.NOT_FOUND);
        setTitle("Categoria sem limite");
        setDetail("Esta categoria não tem limite neste mês.");
    }
}
