package io.github.igorpacheco1.guarda.limites;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

/** Por qual endereço cada pessoa é contada nos limites. */
class IpDeOrigemTests {

    @Test
    void noIpv4ContaOEnderecoInteiro() {
        MockHttpServletRequest pedido = new MockHttpServletRequest();
        pedido.setRemoteAddr("203.0.113.7");

        assertThat(IpDeOrigem.de(pedido)).isEqualTo("203.0.113.7");
    }

    @Test
    void noIpv6TrocarOFimDoEnderecoNaoMudaAContagem() {
        String chave = IpDeOrigem.chave("2001:db8:1:2:aaaa:bbbb:cccc:dddd");

        assertThat(IpDeOrigem.chave("2001:db8:1:2::1")).isEqualTo(chave);
        assertThat(IpDeOrigem.chave("2001:0DB8:0001:0002::FFFF")).isEqualTo(chave);
        assertThat(IpDeOrigem.chave("2001:db8:1:3::1")).isNotEqualTo(chave);
    }

    @Test
    void ipv4EscritoComoIpv6ContaComoIpv4() {
        assertThat(IpDeOrigem.chave("::ffff:203.0.113.7")).isEqualTo("203.0.113.7");
    }

    @Test
    void oQueNaoEUmEnderecoFicaComoVeio() {
        assertThat(IpDeOrigem.chave("isto:nao:e:um:ip")).isEqualTo("isto:nao:e:um:ip");
        assertThat(IpDeOrigem.chave(null)).isNull();
    }
}
