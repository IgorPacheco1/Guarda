package io.github.igorpacheco1.guarda.limites;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * O outro lado de {@link IpRealAtrasDoProxyTests}: se a conexão <b>não</b> vem de um proxy confiável,
 * o cabeçalho é ignorado. Senão, bastaria inventar um IP novo a cada pedido para nunca ser barrado.
 *
 * <p>Aqui o único proxy confiável é 10.0.0.1, e o teste conecta de 127.0.0.1: para o Tomcat, é alguém
 * de fora. O endereço vai entre colchetes porque é uma expressão regular ({@code [.]} é um ponto).
 */
@TestPropertySource(properties = {
        "guarda.limites.max-requisicoes=" + IpDeProxyDesconhecidoTests.MAX_REQUISICOES,
        "server.tomcat.remoteip.internal-proxies=10[.]0[.]0[.]1"
})
class IpDeProxyDesconhecidoTests extends ApiNoTomcatDeVerdade {

    static final int MAX_REQUISICOES = 3;

    @Test
    void inventarUmIpNovoACadaPedidoNaoEscapaDoLimite() throws Exception {
        for (int i = 1; i <= MAX_REQUISICOES; i++) {
            assertThat(pedir("203.0.113." + i)).isEqualTo(200);
        }

        assertThat(pedir("203.0.113.200")).isEqualTo(429);
    }
}
