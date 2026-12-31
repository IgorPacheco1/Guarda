package io.github.igorpacheco1.guarda.cartao;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 404: a pessoa quis desfazer o pagamento de uma fatura que não está marcada como paga. */
public class FaturaNaoPagaException extends ErrorResponseException {

    public FaturaNaoPagaException() {
        super(HttpStatus.NOT_FOUND);
        setTitle("Fatura não paga");
        setDetail("Esta fatura não está marcada como paga.");
    }
}
