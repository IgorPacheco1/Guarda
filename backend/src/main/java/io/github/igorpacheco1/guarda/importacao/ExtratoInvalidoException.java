package io.github.igorpacheco1.guarda.importacao;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/**
 * 400: o arquivo não é um extrato que o Guardá consegue ler, ou tem um lançamento com problema
 * (#273, ADR-0038). A mensagem diz o que está errado e, quando dá, em qual lançamento ou linha,
 * para a pessoa conferir o arquivo.
 */
public class ExtratoInvalidoException extends ErrorResponseException {

    public ExtratoInvalidoException(String mensagem) {
        super(HttpStatus.BAD_REQUEST);
        setTitle("Extrato inválido");
        setDetail(mensagem);
    }
}
