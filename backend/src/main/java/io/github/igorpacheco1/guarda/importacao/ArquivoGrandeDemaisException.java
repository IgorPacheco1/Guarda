package io.github.igorpacheco1.guarda.importacao;

import org.springframework.http.HttpStatusCode;
import org.springframework.web.ErrorResponseException;

/** 413: o arquivo passou do tamanho máximo da importação (#275, ADR-0038). */
public class ArquivoGrandeDemaisException extends ErrorResponseException {

    public ArquivoGrandeDemaisException() {
        // 413 pelo número: o nome da constante mudou entre as versões do Spring.
        super(HttpStatusCode.valueOf(413));
        setTitle("Arquivo grande demais");
        setDetail("O extrato pode ter até 2 MB. Baixe um período menor no app do banco.");
    }
}
