package io.github.igorpacheco1.guarda.limites;

import io.github.igorpacheco1.guarda.TestcontainersConfiguration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

/**
 * Base dos testes que precisam do Tomcat de verdade, numa porta aleatória, e fazem o papel do Caddy.
 * É o Tomcat que troca o IP da conexão pelo do cabeçalho, e o MockMvc não passa por ele.
 *
 * <p>Não usa a {@link TestcontainersConfiguration}: nela o endereço do banco vem de um bean, e o Tomcat
 * sobe (com os filtros, que já pedem o banco) antes de esse bean existir. Aqui o container sobe
 * primeiro e o endereço entra na configuração antes de o Spring começar. O container é um só para as
 * classes filhas, e o Testcontainers o apaga no fim dos testes.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
abstract class ApiNoTomcatDeVerdade {

    private static final PostgreSQLContainer POSTGRES =
            new PostgreSQLContainer(DockerImageName.parse("postgres:18-alpine"))
                    .withInitScript("db/criar-usuario-do-app.sql");

    private static final HttpClient CLIENTE = HttpClient.newHttpClient();

    static {
        POSTGRES.start();
    }

    @Value("${local.server.port}")
    private int porta;

    /** Os mesmos dois usuários do banco da produção (ADR-0034). */
    @DynamicPropertySource
    static void propriedadesDoBanco(DynamicPropertyRegistry registro) {
        registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registro.add("spring.datasource.username", () -> TestcontainersConfiguration.USUARIO_DO_APP);
        registro.add("spring.datasource.password", () -> TestcontainersConfiguration.SENHA_DO_APP);
        registro.add("spring.flyway.user", POSTGRES::getUsername);
        registro.add("spring.flyway.password", POSTGRES::getPassword);
    }

    /**
     * Chama uma rota pública da API, de 127.0.0.1, e devolve o status da resposta.
     *
     * @param xForwardedFor valor do cabeçalho com o IP da pessoa, ou {@code null} para não mandar
     */
    int pedir(String xForwardedFor) throws IOException, InterruptedException {
        HttpRequest.Builder pedido = HttpRequest.newBuilder(
                URI.create("http://127.0.0.1:" + porta + "/api/v1/auth/csrf"));
        if (xForwardedFor != null) {
            pedido.header("X-Forwarded-For", xForwardedFor);
        }
        return CLIENTE.send(pedido.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
    }
}
