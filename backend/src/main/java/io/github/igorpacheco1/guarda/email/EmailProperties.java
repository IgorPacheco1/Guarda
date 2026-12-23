package io.github.igorpacheco1.guarda.email;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Envio de e-mails (ADR-0043), em {@code guarda.email.*}.
 *
 * @param enviador        quem envia: a Brevo, na produção, ou o falso, no desenvolvimento e nos testes
 * @param chaveDaBrevo    chave da API da Brevo; vem da variável de ambiente {@code BREVO_API_KEY}
 * @param remetente       endereço que aparece como remetente; o domínio é autenticado na Brevo
 * @param nomeDoRemetente nome que aparece como remetente
 * @param tempoLimite     quanto esperar a Brevo conectar e, depois, responder
 */
@ConfigurationProperties("guarda.email")
public record EmailProperties(
        @DefaultValue("brevo") Enviador enviador,
        @DefaultValue("") String chaveDaBrevo,
        @DefaultValue("nao-responda@guaraapp.com.br") String remetente,
        @DefaultValue("Guardá") String nomeDoRemetente,
        @DefaultValue("5s") Duration tempoLimite
) {

    /** As opções de {@code guarda.email.enviador}. Outro valor impede a aplicação de subir. */
    public enum Enviador {
        BREVO, FALSO
    }

    /** Sem a chave, que não pode ir parar no log. */
    @Override
    public String toString() {
        return "EmailProperties[enviador=" + enviador + ", remetente=" + remetente + "]";
    }
}
