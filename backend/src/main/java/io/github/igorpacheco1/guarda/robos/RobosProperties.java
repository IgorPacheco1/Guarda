package io.github.igorpacheco1.guarda.robos;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Proteção contra robôs (ADR-0044), em {@code guarda.robos.*}.
 *
 * @param verificacao  o Turnstile, na produção, ou desligada, no desenvolvimento e nos testes
 * @param chaveDoSite  chave pública do widget; vem de {@code TURNSTILE_SITE_KEY}
 * @param chaveSecreta chave que confere as provas; vem de {@code TURNSTILE_SECRET_KEY}
 * @param tempoLimite  quanto esperar o Turnstile conectar e, depois, responder
 */
@ConfigurationProperties("guarda.robos")
public record RobosProperties(
        @DefaultValue("turnstile") Verificacao verificacao,
        @DefaultValue("") String chaveDoSite,
        @DefaultValue("") String chaveSecreta,
        @DefaultValue("5s") Duration tempoLimite
) {

    /** As opções de {@code guarda.robos.verificacao}. Outro valor impede a aplicação de subir. */
    public enum Verificacao {
        TURNSTILE, DESLIGADA
    }

    /** Sem a chave secreta, que não pode ir parar no log. */
    @Override
    public String toString() {
        return "RobosProperties[verificacao=" + verificacao + ", chaveDoSite=" + chaveDoSite + "]";
    }
}
