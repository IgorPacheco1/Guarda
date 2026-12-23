package io.github.igorpacheco1.guarda.usuario;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/**
 * 403: a senha está certa, mas o e-mail ainda não foi confirmado (ADR-0043). Só aparece para quem acertou
 * a senha, então não revela a mais ninguém que a conta existe. O app reconhece este erro pelo título.
 */
public class EmailNaoConfirmadoException extends ErrorResponseException {

    public EmailNaoConfirmadoException() {
        super(HttpStatus.FORBIDDEN);
        setTitle("E-mail não confirmado");
        setDetail("Confirme seu e-mail para entrar. O link está no e-mail que mandamos para você.");
    }
}
