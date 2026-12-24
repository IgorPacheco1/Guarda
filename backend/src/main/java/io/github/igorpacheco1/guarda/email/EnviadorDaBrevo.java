package io.github.igorpacheco1.guarda.email;

import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.util.List;

/**
 * Envia pela API HTTP da Brevo (ADR-0043):
 * <a href="https://developers.brevo.com/reference/send-transac-email">documentação</a>.
 */
class EnviadorDaBrevo implements EnviadorDeEmail {

    static final String ENDERECO = "https://api.brevo.com/v3";

    private final RestClient cliente;
    private final Remetente remetente;

    EnviadorDaBrevo(RestClient.Builder cliente, EmailProperties propriedades) {
        if (propriedades.chaveDaBrevo().isBlank()) {
            // Melhor não subir do que subir e ninguém conseguir confirmar a conta.
            throw new IllegalStateException("Falta a chave da API da Brevo. Defina BREVO_API_KEY, ou, "
                    + "fora da produção, use guarda.email.enviador=falso.");
        }
        this.cliente = cliente
                .baseUrl(ENDERECO)
                .defaultHeader("api-key", propriedades.chaveDaBrevo())
                .build();
        this.remetente = new Remetente(propriedades.nomeDoRemetente(), propriedades.remetente());
    }

    @Override
    public void enviar(Email email) {
        try {
            cliente.post()
                    .uri("/smtp/email")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new Pedido(remetente, List.of(new Destinatario(email.para())), email.assunto(),
                            email.html(), email.texto()))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException ex) {
            // Só o status: a resposta de erro pode repetir o endereço da pessoa.
            throw new FalhaNoEnvioException("a Brevo respondeu " + ex.getStatusCode().value());
        } catch (RestClientException ex) {
            throw new FalhaNoEnvioException("sem resposta da Brevo (" + ex.getClass().getSimpleName() + ")");
        }
    }

    // Os nomes dos campos são os da API da Brevo.

    record Pedido(Remetente sender, List<Destinatario> to, String subject, String htmlContent,
                          String textContent) {
    }

    record Remetente(String name, String email) {
    }

    record Destinatario(String email) {
    }
}
