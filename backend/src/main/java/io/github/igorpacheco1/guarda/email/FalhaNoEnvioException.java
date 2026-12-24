package io.github.igorpacheco1.guarda.email;

/**
 * O serviço de e-mail recusou o pedido ou não respondeu. A mensagem diz só o motivo técnico, porque vai
 * para o log: nada do endereço nem do conteúdo do e-mail.
 */
public class FalhaNoEnvioException extends RuntimeException {

    public FalhaNoEnvioException(String motivo) {
        super(motivo);
    }
}
