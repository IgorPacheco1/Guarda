package io.github.igorpacheco1.guarda.email;

import io.github.igorpacheco1.guarda.email.EmailProperties.Enviador;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

/** O pedido à Brevo, com um servidor HTTP falso: nenhum e-mail sai daqui. */
class EnviadorDaBrevoTests {

    private static final Email EMAIL = new Email("ana@email.com", "Assunto", "texto puro", "<p>html</p>");
    private static final String ENDERECO = "https://api.brevo.com/v3/smtp/email";

    private MockRestServiceServer brevo;
    private EnviadorDaBrevo enviador;

    @BeforeEach
    void montar() {
        RestClient.Builder cliente = RestClient.builder();
        brevo = MockRestServiceServer.bindTo(cliente).build();
        enviador = new EnviadorDaBrevo(cliente, comAChave("chave-de-teste"));
    }

    @Test
    void mandaOEmailNoFormatoDaBrevo() {
        brevo.expect(requestTo(ENDERECO))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("api-key", "chave-de-teste"))
                .andExpect(jsonPath("$.sender.email").value("nao-responda@exemplo.com"))
                .andExpect(jsonPath("$.sender.name").value("Guardá"))
                .andExpect(jsonPath("$.to.length()").value(1))
                .andExpect(jsonPath("$.to[0].email").value("ana@email.com"))
                .andExpect(jsonPath("$.subject").value("Assunto"))
                .andExpect(jsonPath("$.textContent").value("texto puro"))
                .andExpect(jsonPath("$.htmlContent").value("<p>html</p>"))
                .andRespond(withStatus(HttpStatus.CREATED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"messageId\":\"<1@brevo>\"}"));

        enviador.enviar(EMAIL);

        brevo.verify();
    }

    @Test
    void aRecusaDaBrevoViraFalhaSoComOStatus() {
        brevo.expect(requestTo(ENDERECO)).andRespond(withStatus(HttpStatus.BAD_REQUEST)
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"message\":\"ana@email.com is not valid\"}"));

        assertThatThrownBy(() -> enviador.enviar(EMAIL))
                .isInstanceOf(FalhaNoEnvioException.class)
                .hasMessage("a Brevo respondeu 400")
                .hasNoCause();
    }

    @Test
    void semRespostaTambemViraFalha() {
        brevo.expect(requestTo(ENDERECO)).andRespond(withException(new IOException("fora do ar")));

        assertThatThrownBy(() -> enviador.enviar(EMAIL))
                .isInstanceOf(FalhaNoEnvioException.class)
                .hasMessageStartingWith("sem resposta da Brevo");
    }

    @Test
    void semAChaveNaoDaParaCriar() {
        assertThatThrownBy(() -> new EnviadorDaBrevo(RestClient.builder(), comAChave(" ")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("BREVO_API_KEY");
    }

    @Test
    void aChaveNaoApareceNoLogDaConfiguracao() {
        assertThat(comAChave("chave-de-teste").toString()).doesNotContain("chave-de-teste");
    }

    private static EmailProperties comAChave(String chave) {
        return new EmailProperties(Enviador.BREVO, chave, "nao-responda@exemplo.com", "Guardá",
                Duration.ofSeconds(1));
    }
}
