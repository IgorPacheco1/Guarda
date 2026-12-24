package io.github.igorpacheco1.guarda.robos;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/** 400: a prova do Turnstile não vale. A resposta não diz o motivo, que só ajudaria um robô. */
public class VerificacaoRecusadaException extends ErrorResponseException {

    public VerificacaoRecusadaException() {
        super(HttpStatus.BAD_REQUEST);
        setTitle("Verificação não concluída");
        setDetail("Não deu para confirmar que você é uma pessoa. Tente de novo.");
    }
}
