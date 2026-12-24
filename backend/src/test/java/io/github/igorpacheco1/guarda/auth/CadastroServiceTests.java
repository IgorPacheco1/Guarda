package io.github.igorpacheco1.guarda.auth;

import io.github.igorpacheco1.guarda.limites.LimiteDeCadastros;
import io.github.igorpacheco1.guarda.limites.LimiteExcedidoException;
import io.github.igorpacheco1.guarda.limites.LimitesProperties;
import io.github.igorpacheco1.guarda.usuario.ContaCadastrada;
import io.github.igorpacheco1.guarda.usuario.EmailJaCadastradoException;
import io.github.igorpacheco1.guarda.usuario.UsuarioService;
import io.github.igorpacheco1.guarda.usuario.dto.CadastroRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Testes de unidade do {@link CadastroService}: quando o limite conta e barra, e qual e-mail sai. */
@ExtendWith(MockitoExtension.class)
class CadastroServiceTests {

    private static final String IP = "203.0.113.7";
    private static final CadastroRequest PEDIDO = new CadastroRequest("ana@email.com", "uma senha longa", "Ana");
    private static final ContaCadastrada CRIADA = new ContaCadastrada(UUID.randomUUID(), "ana@email.com", false);

    @Mock
    private UsuarioService usuarioService;

    @Mock
    private ConfirmacaoDeEmailService confirmacao;

    private LimiteDeCadastros limite;
    private CadastroService service;

    @BeforeEach
    void montar() {
        // Máximo de 2 cadastros por hora, para o teste ficar curto.
        limite = new LimiteDeCadastros(new LimitesProperties(120, Duration.ofMinutes(1), 2, Duration.ofHours(1),
                        10, Duration.ofHours(1), 30, Duration.ofHours(1), 5, Duration.ofHours(1), 10, Duration.ofHours(1)),
                Clock.fixed(Instant.parse("2026-11-25T12:00:00Z"), ZoneOffset.UTC));
        service = new CadastroService(usuarioService, confirmacao, limite);
    }

    @Test
    void cadastroQueDaCertoContaNoLimiteDoIp() {
        when(usuarioService.cadastrar(PEDIDO)).thenReturn(CRIADA);

        service.cadastrar(PEDIDO, IP);
        service.cadastrar(PEDIDO, IP);

        assertThat(limite.esperaSeCheio(IP)).contains(Duration.ofHours(1));
    }

    @Test
    void comOLimiteCheioRecusaAntesDeCadastrar() {
        when(usuarioService.cadastrar(PEDIDO)).thenReturn(CRIADA);
        service.cadastrar(PEDIDO, IP);
        service.cadastrar(PEDIDO, IP);

        assertThatThrownBy(() -> service.cadastrar(PEDIDO, IP))
                .isInstanceOf(LimiteExcedidoException.class);
        // Só as duas primeiras chegaram ao cadastro.
        verify(usuarioService, times(2)).cadastrar(any());
        verify(usuarioService, times(2)).apagarNaoConfirmadas();
    }

    @Test
    void contaNovaRecebeOLinkDeConfirmacao() {
        when(usuarioService.cadastrar(PEDIDO)).thenReturn(CRIADA);

        service.cadastrar(PEDIDO, IP);

        verify(confirmacao).enviarLink(CRIADA.id(), "ana@email.com");
        verify(confirmacao, never()).avisarQueJaTemConta(any());
    }

    @Test
    void quemJaTemContaRecebeUmAvisoEACotaEGastaDoMesmoJeito() {
        when(usuarioService.cadastrar(PEDIDO))
                .thenReturn(new ContaCadastrada(UUID.randomUUID(), "ana@email.com", true));

        service.cadastrar(PEDIDO, IP);
        service.cadastrar(PEDIDO, IP);

        verify(confirmacao, times(2)).avisarQueJaTemConta("ana@email.com");
        verify(confirmacao, never()).enviarLink(any(), any());
        assertThat(limite.esperaSeCheio(IP)).isPresent();
    }

    @Test
    void doisCadastrosJuntosDoMesmoEmailNaoDaoErroNemMandamDoisLinks() {
        when(usuarioService.cadastrar(PEDIDO)).thenThrow(new EmailJaCadastradoException());

        service.cadastrar(PEDIDO, IP);

        verifyNoInteractions(confirmacao);
    }

    @Test
    void oLimiteDeUmIpNaoBarraOutro() {
        when(usuarioService.cadastrar(PEDIDO)).thenReturn(CRIADA);
        service.cadastrar(PEDIDO, IP);
        service.cadastrar(PEDIDO, IP);

        service.cadastrar(PEDIDO, "198.51.100.9");

        verify(usuarioService, times(3)).cadastrar(PEDIDO);
    }
}
