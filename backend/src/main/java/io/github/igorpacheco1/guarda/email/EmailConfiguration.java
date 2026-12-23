package io.github.igorpacheco1.guarda.email;

import io.github.igorpacheco1.guarda.limites.LimiteDeEmails;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.util.concurrent.Executor;

/**
 * Escolhe quem envia os e-mails (ADR-0043), por {@code guarda.email.enviador}. O padrão é a Brevo: um
 * servidor sem a configuração de e-mail não sobe, em vez de fingir que envia.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(EmailProperties.class)
public class EmailConfiguration {

    @Configuration(proxyBeanMethods = false)
    @ConditionalOnProperty(name = "guarda.email.enviador", havingValue = "brevo", matchIfMissing = true)
    static class ComABrevo {

        @Bean
        EnviadorDaBrevo enviadorDaBrevo(EmailProperties propriedades) {
            HttpClient http = HttpClient.newBuilder().connectTimeout(propriedades.tempoLimite()).build();
            JdkClientHttpRequestFactory conexoes = new JdkClientHttpRequestFactory(http);
            conexoes.setReadTimeout(propriedades.tempoLimite());
            return new EnviadorDaBrevo(RestClient.builder().requestFactory(conexoes), propriedades);
        }

        /** Em segundo plano, nas threads que o Spring Boot já cria para tarefas. */
        @Bean
        EnvioDeEmails envioDeEmails(EnviadorDaBrevo enviador, LimiteDeEmails limite,
                                    @Qualifier("applicationTaskExecutor") Executor executor) {
            return new EnvioDeEmails(enviador, limite, executor);
        }
    }

    @Configuration(proxyBeanMethods = false)
    @ConditionalOnProperty(name = "guarda.email.enviador", havingValue = "falso")
    static class DeMentira {

        @Bean
        EnviadorFalso enviadorFalso() {
            return new EnviadorFalso();
        }

        /** Na hora, na mesma thread: nos testes, o e-mail já está lá quando a resposta chega. */
        @Bean
        EnvioDeEmails envioDeEmails(EnviadorFalso enviador, LimiteDeEmails limite) {
            return new EnvioDeEmails(enviador, limite, Runnable::run);
        }
    }
}
