package io.github.igorpacheco1.guarda.email;

import io.github.igorpacheco1.guarda.email.EmailProperties.Enviador;
import io.github.igorpacheco1.guarda.email.ModeloDeEmail.Botao;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;

/**
 * Manda um e-mail de verdade pela Brevo, para conferir a chave, o domínio e a aparência. Só roda quando
 * alguém pede, dizendo para onde: no CI e no dia a dia, é pulado. Como usar: backend/README.md.
 */
@EnabledIfEnvironmentVariable(named = "GUARDA_EMAIL_DE_TESTE", matches = ".+@.+")
class EnvioDeVerdadeTests {

    @Test
    void mandaUmEmailDeTeste() {
        EnviadorDaBrevo enviador = new EnviadorDaBrevo(RestClient.builder(), new EmailProperties(Enviador.BREVO,
                System.getenv("BREVO_API_KEY"), "nao-responda@guaraapp.com.br", "Guardá", Duration.ofSeconds(10)));

        Email email = ModeloDeEmail.comBotao(System.getenv("GUARDA_EMAIL_DE_TESTE"), "Teste de envio do Guardá",
                "Teste", List.of("Se você está lendo isto, o envio de e-mails funciona."),
                new Botao("Abrir o Guardá", "https://guaraapp.com.br"), List.of("Pode apagar este e-mail."));

        assertThatCode(() -> enviador.enviar(email)).doesNotThrowAnyException();
    }
}
