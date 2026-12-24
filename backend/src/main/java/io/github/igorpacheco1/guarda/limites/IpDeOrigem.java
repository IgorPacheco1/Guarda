package io.github.igorpacheco1.guarda.limites;

import jakarta.servlet.http.HttpServletRequest;

import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;

/**
 * Por qual endereço os limites contam uma pessoa (ADR-0035).
 *
 * <p>No IPv4, é o próprio endereço. No IPv6, é a <b>rede /64</b>: uma conexão comum recebe pelo menos um
 * bloco desses, com bilhões de bilhões de endereços, e bastaria trocar de endereço a cada pedido para
 * nunca chegar ao limite.
 */
public final class IpDeOrigem {

    private static final int BYTES_DA_REDE = 8;

    private IpDeOrigem() {
    }

    /** O endereço de quem fez o pedido, já lido atrás do proxy (#360). */
    public static String de(HttpServletRequest request) {
        return chave(request.getRemoteAddr());
    }

    static String chave(String ip) {
        // Só um IPv6 tem ":". Conferir antes evita que um nome chegue ao getByName, que o buscaria no DNS.
        if (ip == null || ip.indexOf(':') < 0) {
            return ip;
        }
        try {
            // Um IPv4 escrito como IPv6 (::ffff:203.0.113.7) sai daqui como IPv4.
            InetAddress endereco = InetAddress.getByName(ip);
            if (!(endereco instanceof Inet6Address)) {
                return endereco.getHostAddress();
            }
            byte[] rede = endereco.getAddress();
            for (int i = BYTES_DA_REDE; i < rede.length; i++) {
                rede[i] = 0;
            }
            return InetAddress.getByAddress(rede).getHostAddress() + "/64";
        } catch (UnknownHostException e) {
            return ip;
        }
    }
}
