package io.github.igorpacheco1.guarda.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Links mandados por e-mail (ADR-0043), em {@code guarda.links.*}.
 *
 * @param enderecoDoApp         onde o app está, sem barra no fim; é o começo dos links
 * @param validadeDaConfirmacao por quanto tempo vale o link que confirma o e-mail
 */
@ConfigurationProperties("guarda.links")
public record LinksProperties(
        @DefaultValue("https://guaraapp.com.br") String enderecoDoApp,
        @DefaultValue("24h") Duration validadeDaConfirmacao
) {
}
