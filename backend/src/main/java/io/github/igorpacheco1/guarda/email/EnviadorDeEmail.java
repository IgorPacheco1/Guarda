package io.github.igorpacheco1.guarda.email;

/**
 * Entrega um e-mail (ADR-0043). Há dois: o {@link EnviadorDaBrevo}, da produção, e o
 * {@link EnviadorFalso}, do desenvolvimento e dos testes. Quem precisa mandar um e-mail usa o
 * {@link EnvioDeEmails}, que cuida do limite e das falhas.
 */
public interface EnviadorDeEmail {

    /** @throws FalhaNoEnvioException se o e-mail não pôde ser entregue ao serviço */
    void enviar(Email email);
}
