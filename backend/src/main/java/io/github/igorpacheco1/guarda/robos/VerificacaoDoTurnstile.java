package io.github.igorpacheco1.guarda.robos;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Confere a prova no Cloudflare Turnstile (ADR-0044):
 * <a href="https://developers.cloudflare.com/turnstile/get-started/server-side-validation/">documentação</a>.
 *
 * <p>O IP da pessoa é opcional nesse pedido e não é enviado: menos um dado que sai daqui.
 */
@Slf4j
class VerificacaoDoTurnstile implements VerificacaoDeRobos {

    static final String ENDERECO = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

    /** O tamanho máximo que a documentação dá para uma prova. */
    private static final int TAMANHO_MAXIMO = 2048;

    /** Erros da prova, e não nossos: a pessoa resolve tentando de novo. */
    private static final Set<String> CULPA_DA_PROVA =
            Set.of("missing-input-response", "invalid-input-response", "timeout-or-duplicate");

    private final RestClient cliente;
    private final String chaveDoSite;
    private final String chaveSecreta;

    VerificacaoDoTurnstile(RestClient.Builder cliente, RobosProperties propriedades) {
        if (propriedades.chaveDoSite().isBlank() || propriedades.chaveSecreta().isBlank()) {
            // Melhor não subir do que subir e ninguém conseguir criar conta.
            throw new IllegalStateException("Faltam as chaves do Turnstile. Defina TURNSTILE_SITE_KEY e "
                    + "TURNSTILE_SECRET_KEY, ou, fora da produção, use guarda.robos.verificacao=desligada.");
        }
        this.cliente = cliente.build();
        this.chaveDoSite = propriedades.chaveDoSite();
        this.chaveSecreta = propriedades.chaveSecreta();
    }

    @Override
    public Optional<String> chaveDoSite() {
        return Optional.of(chaveDoSite);
    }

    @Override
    public void exigirPessoa(String prova) {
        if (prova == null || prova.isBlank() || prova.length() > TAMANHO_MAXIMO) {
            throw new VerificacaoRecusadaException();
        }
        Resposta resposta = perguntar(prova);
        if (resposta.success()) {
            return;
        }
        List<String> erros = resposta.erros() == null ? List.of() : resposta.erros();
        if (!erros.isEmpty() && CULPA_DA_PROVA.containsAll(erros)) {
            throw new VerificacaoRecusadaException();
        }
        // Chave errada ou problema do lado do Cloudflare: ninguém consegue passar até alguém olhar.
        log.error("O Turnstile recusou a verificação: {}.", erros);
        throw new VerificacaoIndisponivelException();
    }

    private Resposta perguntar(String prova) {
        Resposta resposta;
        try {
            resposta = cliente.post()
                    .uri(ENDERECO)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new Pergunta(chaveSecreta, prova))
                    .retrieve()
                    // Uma chave errada pode vir com status 4xx e o motivo no corpo, que é lido igual.
                    .onStatus(status -> status.is4xxClientError(), (pedido, recebida) -> { })
                    .body(Resposta.class);
        } catch (RestClientException ex) {
            // Só o tipo do erro: a mensagem poderia trazer parte da resposta.
            log.error("Sem resposta do Turnstile: {}.", ex.getClass().getSimpleName());
            throw new VerificacaoIndisponivelException();
        }
        if (resposta == null) {
            log.error("O Turnstile respondeu sem corpo.");
            throw new VerificacaoIndisponivelException();
        }
        return resposta;
    }

    // Os nomes dos campos são os da API do Turnstile.

    record Pergunta(String secret, String response) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Resposta(boolean success, @JsonProperty("error-codes") List<String> erros) {
    }
}
