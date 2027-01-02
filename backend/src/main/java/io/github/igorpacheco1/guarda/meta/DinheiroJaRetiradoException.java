package io.github.igorpacheco1.guarda.meta;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 409: desfazer um "guardar" deixaria a meta com menos de zero, porque o dinheiro já foi retirado. */
public class DinheiroJaRetiradoException extends ErrorResponseException {

    public DinheiroJaRetiradoException() {
        super(HttpStatus.CONFLICT);
        setTitle("Dinheiro já retirado");
        setDetail("Não dá para desfazer: uma parte deste valor já foi retirada da meta. Desfaça a retirada primeiro.");
    }
}
