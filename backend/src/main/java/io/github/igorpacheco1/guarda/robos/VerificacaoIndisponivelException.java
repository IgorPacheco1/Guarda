package io.github.igorpacheco1.guarda.robos;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/**
 * 503: o Turnstile não respondeu, ou recusou a nossa chave. O pedido não segue: deixar passar abriria a
 * porta justamente quando ninguém está conferindo.
 */
public class VerificacaoIndisponivelException extends ErrorResponseException {

    public VerificacaoIndisponivelException() {
        super(HttpStatus.SERVICE_UNAVAILABLE);
        setTitle("Verificação indisponível");
        setDetail("A verificação de segurança não respondeu. Tente de novo em alguns minutos.");
    }
}
