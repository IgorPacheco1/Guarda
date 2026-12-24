package io.github.igorpacheco1.guarda.email;

import io.github.igorpacheco1.guarda.limites.LimiteDeEmails;
import io.github.igorpacheco1.guarda.limites.LimitesProperties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.time.Clock;
import java.time.Duration;
import java.util.concurrent.Executor;

import static org.assertj.core.api.Assertions.assertThat;

/** Quem envia em cada ambiente: a produção não pode subir fingindo que manda e-mails. */
class EmailConfigurationTests {

    private final ApplicationContextRunner contexto = new ApplicationContextRunner()
            .withUserConfiguration(EmailConfiguration.class)
            .withBean(LimiteDeEmails.class, EmailConfigurationTests::limite)
            .withBean("applicationTaskExecutor", Executor.class, () -> Runnable::run);

    @Test
    void oPadraoEABrevo() {
        contexto.withPropertyValues("guarda.email.chave-da-brevo=chave").run(app -> assertThat(app)
                .hasNotFailed()
                .hasSingleBean(EnvioDeEmails.class)
                .hasSingleBean(EnviadorDaBrevo.class)
                .doesNotHaveBean(EnviadorFalso.class));
    }

    @Test
    void semAChaveAProducaoNaoSobe() {
        contexto.run(app -> {
            assertThat(app).hasFailed();
            assertThat(app.getStartupFailure()).rootCause().hasMessageContaining("BREVO_API_KEY");
        });
    }

    @Test
    void oFalsoNaoPrecisaDeChave() {
        contexto.withPropertyValues("guarda.email.enviador=falso").run(app -> assertThat(app)
                .hasNotFailed()
                .hasSingleBean(EnvioDeEmails.class)
                .hasSingleBean(EnviadorFalso.class)
                .doesNotHaveBean(EnviadorDaBrevo.class));
    }

    @Test
    void umNomeErradoNaoPassaDespercebido() {
        contexto.withPropertyValues("guarda.email.enviador=brevoo").run(app -> assertThat(app).hasFailed());
    }

    private static LimiteDeEmails limite() {
        Duration hora = Duration.ofHours(1);
        return new LimiteDeEmails(new LimitesProperties(120, Duration.ofMinutes(1), 3, hora, 10, hora, 30, hora,
                5, hora, 10, hora), Clock.systemUTC());
    }
}
