package io.github.igorpacheco1.guarda.robos;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;

/**
 * Liga ou desliga a proteção contra robôs (ADR-0044), por {@code guarda.robos.verificacao}. O padrão é
 * ligada: um servidor sem as chaves não sobe, em vez de ficar sem proteção sem ninguém notar.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(RobosProperties.class)
public class RobosConfiguration {

    @Bean
    @ConditionalOnProperty(name = "guarda.robos.verificacao", havingValue = "turnstile", matchIfMissing = true)
    VerificacaoDeRobos verificacaoDoTurnstile(RobosProperties propriedades) {
        HttpClient http = HttpClient.newBuilder().connectTimeout(propriedades.tempoLimite()).build();
        JdkClientHttpRequestFactory conexoes = new JdkClientHttpRequestFactory(http);
        conexoes.setReadTimeout(propriedades.tempoLimite());
        return new VerificacaoDoTurnstile(RestClient.builder().requestFactory(conexoes), propriedades);
    }

    @Bean
    @ConditionalOnProperty(name = "guarda.robos.verificacao", havingValue = "desligada")
    VerificacaoDeRobos verificacaoDesligada() {
        return new VerificacaoDesligada();
    }
}
