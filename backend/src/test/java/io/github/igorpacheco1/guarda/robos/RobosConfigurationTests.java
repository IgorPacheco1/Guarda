package io.github.igorpacheco1.guarda.robos;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;

/** A produção não pode subir sem a proteção contra robôs por esquecimento. */
class RobosConfigurationTests {

    private final ApplicationContextRunner contexto =
            new ApplicationContextRunner().withUserConfiguration(RobosConfiguration.class);

    @Test
    void oPadraoEOTurnstile() {
        contexto.withPropertyValues("guarda.robos.chave-do-site=publica", "guarda.robos.chave-secreta=secreta")
                .run(app -> {
                    assertThat(app).hasNotFailed();
                    assertThat(app.getBean(VerificacaoDeRobos.class)).isInstanceOf(VerificacaoDoTurnstile.class);
                    assertThat(app.getBean(VerificacaoDeRobos.class).chaveDoSite()).contains("publica");
                });
    }

    @Test
    void semUmaDasChavesNaoSobe() {
        contexto.withPropertyValues("guarda.robos.chave-do-site=publica").run(app -> {
            assertThat(app).hasFailed();
            assertThat(app.getStartupFailure()).rootCause().hasMessageContaining("TURNSTILE_SECRET_KEY");
        });
    }

    @Test
    void desligadaNaoPrecisaDeChaveEDeixaPassar() {
        contexto.withPropertyValues("guarda.robos.verificacao=desligada").run(app -> {
            assertThat(app).hasNotFailed();
            VerificacaoDeRobos verificacao = app.getBean(VerificacaoDeRobos.class);
            assertThat(verificacao.chaveDoSite()).isEmpty();
            verificacao.exigirPessoa(null);
        });
    }

    @Test
    void umNomeErradoNaoDesligaAProtecao() {
        contexto.withPropertyValues("guarda.robos.verificacao=desligado").run(app -> assertThat(app).hasFailed());
    }
}
