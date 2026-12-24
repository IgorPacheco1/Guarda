package io.github.igorpacheco1.guarda.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Testes de unidade dos tokens dos links: tamanho, só o hash guardado, prazo e uso único. */
@ExtendWith(MockitoExtension.class)
class TokensDeEmailTests {

    private static final Instant AGORA = Instant.parse("2026-12-23T12:00:00Z");
    private static final UUID ANA = UUID.randomUUID();
    private static final TipoDeToken TIPO = TipoDeToken.CONFIRMAR_EMAIL;

    @Mock
    private TokensDeEmailRepository repository;

    private TokensDeEmail tokens;

    @BeforeEach
    void montar() {
        tokens = new TokensDeEmail(repository, Clock.fixed(AGORA, ZoneOffset.UTC));
    }

    @Test
    void oTokenTem256BitsEOBancoRecebeSoOHash() {
        String token = tokens.criar(ANA, TIPO, Duration.ofHours(24));

        assertThat(token).matches("[A-Za-z0-9_-]{43}");
        ArgumentCaptor<String> hash = ArgumentCaptor.forClass(String.class);
        verify(repository).guardar(eq(ANA), eq(TIPO), hash.capture(), eq(AGORA), eq(AGORA.plus(Duration.ofHours(24))));
        assertThat(hash.getValue()).hasSize(64).isEqualTo(TokensDeEmail.hash(token));
        assertThat(tokens.criar(ANA, TIPO, Duration.ofHours(24))).isNotEqualTo(token);
    }

    @Test
    void usarDevolveODonoEMarcaComoUsado() {
        guardado(AGORA.plusSeconds(1), null);
        when(repository.marcarComoUsado(ANA, TokensDeEmail.hash("abc"), AGORA)).thenReturn(true);

        assertThat(tokens.usar("abc", TIPO)).isEqualTo(ANA);
    }

    @Test
    void noInstanteEmQueVenceJaNaoVale() {
        guardado(AGORA, null);

        recusa(HttpStatus.GONE);
        verify(repository, never()).marcarComoUsado(any(), any(), any());
    }

    @Test
    void jaUsadoAvisaMesmoDepoisDeVencer() {
        guardado(AGORA.minusSeconds(60), AGORA.minusSeconds(120));

        recusa(HttpStatus.CONFLICT);
    }

    @Test
    void doisCliquesJuntosSoUmConfirma() {
        guardado(AGORA.plusSeconds(60), null);
        when(repository.marcarComoUsado(ANA, TokensDeEmail.hash("abc"), AGORA)).thenReturn(false);

        recusa(HttpStatus.CONFLICT);
    }

    @Test
    void desconhecidoRetorna404() {
        when(repository.achar(TIPO, TokensDeEmail.hash("abc"))).thenReturn(Optional.empty());

        recusa(HttpStatus.NOT_FOUND);
    }

    private void guardado(Instant venceEm, Instant usadoEm) {
        when(repository.achar(TIPO, TokensDeEmail.hash("abc")))
                .thenReturn(Optional.of(new TokensDeEmailRepository.Guardado(ANA, venceEm, usadoEm)));
    }

    private void recusa(HttpStatus status) {
        assertThatThrownBy(() -> tokens.usar("abc", TIPO))
                .isInstanceOfSatisfying(LinkInvalidoException.class,
                        erro -> assertThat(erro.getStatusCode()).isEqualTo(status));
    }
}
