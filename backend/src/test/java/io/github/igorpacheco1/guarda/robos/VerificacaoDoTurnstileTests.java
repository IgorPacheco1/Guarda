package io.github.igorpacheco1.guarda.robos;

import io.github.igorpacheco1.guarda.robos.RobosProperties.Verificacao;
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
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

/** A pergunta ao Turnstile, com um servidor HTTP falso: nada sai daqui. */
class VerificacaoDoTurnstileTests {

    private MockRestServiceServer turnstile;
    private VerificacaoDoTurnstile verificacao;

    @BeforeEach
    void montar() {
        RestClient.Builder cliente = RestClient.builder();
        turnstile = MockRestServiceServer.bindTo(cliente).build();
        verificacao = new VerificacaoDoTurnstile(cliente, comAsChaves("chave-do-site", "chave-secreta"));
    }

    @Test
    void umaProvaQueValeDeixaPassar() {
        turnstile.expect(requestTo("https://challenges.cloudflare.com/turnstile/v0/siteverify"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.secret").value("chave-secreta"))
                .andExpect(jsonPath("$.response").value("a-prova"))
                .andExpect(jsonPath("$.remoteip").doesNotExist())
                .andRespond(withStatus(HttpStatus.OK).contentType(MediaType.APPLICATION_JSON).body("""
                        {"success": true, "challenge_ts": "2026-12-24T12:00:00Z", "hostname": "guaraapp.com.br",
                         "error-codes": [], "action": "cadastro"}
                        """));

        assertThatCode(() -> verificacao.exigirPessoa("a-prova")).doesNotThrowAnyException();
        turnstile.verify();
    }

    @Test
    void semProvaOuGrandeDemaisRecusaSemPerguntar() {
        for (String prova : new String[]{null, " ", "a".repeat(2049)}) {
            assertThatThrownBy(() -> verificacao.exigirPessoa(prova)).isInstanceOf(VerificacaoRecusadaException.class);
        }
        turnstile.verify();
    }

    @Test
    void provaInvalidaVencidaOuRepetidaERecusada() {
        for (String motivo : new String[]{"invalid-input-response", "timeout-or-duplicate"}) {
            turnstile.reset();
            responder(HttpStatus.OK, motivo);

            assertThatThrownBy(() -> verificacao.exigirPessoa("a-prova"))
                    .isInstanceOf(VerificacaoRecusadaException.class);
        }
    }

    @Test
    void aNossaChaveErradaNaoECulpaDaPessoa() {
        responder(HttpStatus.BAD_REQUEST, "invalid-input-secret");

        assertThatThrownBy(() -> verificacao.exigirPessoa("a-prova"))
                .isInstanceOf(VerificacaoIndisponivelException.class);
    }

    @Test
    void comOTurnstileForaDoArNinguemPassa() {
        turnstile.expect(requestTo(VerificacaoDoTurnstile.ENDERECO))
                .andRespond(withException(new IOException("fora do ar")));
        assertThatThrownBy(() -> verificacao.exigirPessoa("a-prova"))
                .isInstanceOf(VerificacaoIndisponivelException.class);

        turnstile.reset();
        turnstile.expect(requestTo(VerificacaoDoTurnstile.ENDERECO)).andRespond(withServerError());
        assertThatThrownBy(() -> verificacao.exigirPessoa("a-prova"))
                .isInstanceOf(VerificacaoIndisponivelException.class);
    }

    @Test
    void aChaveSecretaNaoApareceNoLogDaConfiguracao() {
        assertThat(comAsChaves("chave-do-site", "chave-secreta").toString()).doesNotContain("chave-secreta");
    }

    private void responder(HttpStatus status, String motivo) {
        turnstile.expect(requestTo(VerificacaoDoTurnstile.ENDERECO))
                .andRespond(withStatus(status).contentType(MediaType.APPLICATION_JSON)
                        .body("{\"success\": false, \"error-codes\": [\"%s\"]}".formatted(motivo)));
    }

    private static RobosProperties comAsChaves(String doSite, String secreta) {
        return new RobosProperties(Verificacao.TURNSTILE, doSite, secreta, Duration.ofSeconds(1));
    }
}
