package io.github.igorpacheco1.guarda.importacao;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

/**
 * 415: o arquivo não é um extrato em texto (um PDF, uma imagem, um zip...), seja qual for a
 * extensão ou o tipo que o navegador disse (#275, ADR-0038). O tipo é conferido pelo conteúdo.
 */
public class ArquivoNaoAceitoException extends ErrorResponseException {

    public ArquivoNaoAceitoException() {
        super(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        setTitle("Arquivo não aceito");
        setDetail("Envie o extrato em .ofx ou .csv, como o banco entrega.");
    }
}
