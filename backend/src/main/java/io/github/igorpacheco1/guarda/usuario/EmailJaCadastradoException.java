package io.github.igorpacheco1.guarda.usuario;

/**
 * Dois cadastros do mesmo e-mail chegaram juntos e o outro gravou primeiro. Não vira resposta da API: o
 * cadastro responde igual com ou sem conta (ADR-0043), e o outro pedido já mandou o link.
 */
public class EmailJaCadastradoException extends RuntimeException {

    public EmailJaCadastradoException() {
        super("Já existe uma conta com este e-mail.");
    }
}
