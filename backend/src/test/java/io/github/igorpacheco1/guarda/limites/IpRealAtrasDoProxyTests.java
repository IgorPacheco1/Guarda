package io.github.igorpacheco1.guarda.limites;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Na produção, toda conexão chega à API pelo Caddy (ADR-0042). Os limites por IP (ADR-0035) têm que
 * contar a pessoa, e não o Caddy, que é o mesmo para todo mundo.
 *
 * <p>O teste conecta de 127.0.0.1, uma das faixas privadas em que o Tomcat confia, como a da rede do
 * Docker. O limite é pequeno só para o teste ser curto; a leitura do IP é a do
 * {@code application.yaml}, a mesma da produção.
 */
@TestPropertySource(properties = "guarda.limites.max-requisicoes=" + IpRealAtrasDoProxyTests.MAX_REQUISICOES)
class IpRealAtrasDoProxyTests extends ApiNoTomcatDeVerdade {

    static final int MAX_REQUISICOES = 3;

    private static final String ANA = "203.0.113.7";
    private static final String BIA = "203.0.113.8";

    @Test
    void duasPessoasAtrasDoMesmoProxyTemLimitesSeparados() throws Exception {
        gastarACota(ANA);

        assertThat(pedir(ANA)).isEqualTo(429);
        assertThat(pedir(BIA)).isEqualTo(200);
    }

    @Test
    void enderecosIpv6TambemSaoLidos() throws Exception {
        gastarACota("2001:db8::7");

        assertThat(pedir("2001:db8::7")).isEqualTo(429);
        // Outro endereço da mesma rede /64 é a mesma conexão; outra rede, não.
        assertThat(pedir("2001:db8::1:2:3:4")).isEqualTo(429);
        assertThat(pedir("2001:db8:1::8")).isEqualTo(200);
    }

    @Test
    void umIpInventadoNoComecoDaListaNaoEnganaOLimite() throws Exception {
        gastarACota(ANA);

        // Cada proxy acrescenta no fim o endereço de quem falou com ele. O começo da lista é o que a
        // própria pessoa mandou, e não vale nada.
        assertThat(pedir("198.51.100.1, " + ANA)).isEqualTo(429);
        assertThat(pedir("198.51.100.2, " + ANA)).isEqualTo(429);
    }

    @Test
    void semOCabecalhoValeOIpDaConexao() throws Exception {
        gastarACota(null);

        assertThat(pedir(null)).isEqualTo(429);
        assertThat(pedir(ANA)).isEqualTo(200);
    }

    private void gastarACota(String ip) throws Exception {
        for (int i = 0; i < MAX_REQUISICOES; i++) {
            assertThat(pedir(ip)).isEqualTo(200);
        }
    }
}
