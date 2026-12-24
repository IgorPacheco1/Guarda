package io.github.igorpacheco1.guarda.auth;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Cria e confere os tokens dos links mandados por e-mail (ADR-0043): 256 bits aleatórios, válidos por um
 * tempo e uma vez só. O token existe apenas no e-mail; o banco guarda o SHA-256 dele. Um hash rápido
 * basta aqui, ao contrário da senha: ninguém adivinha 256 bits aleatórios.
 */
@Service
@RequiredArgsConstructor
public class TokensDeEmail {

    private static final int TAMANHO_EM_BYTES = 32;

    private final TokensDeEmailRepository repository;
    private final Clock clock;
    private final SecureRandom sorteio = new SecureRandom();

    /** Cria um token e invalida o anterior do mesmo tipo. É a única vez em que ele aparece inteiro. */
    @Transactional
    public String criar(UUID usuarioId, TipoDeToken tipo, Duration validade) {
        byte[] bytes = new byte[TAMANHO_EM_BYTES];
        sorteio.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant agora = clock.instant();
        repository.guardar(usuarioId, tipo, hash(token), agora, agora.plus(validade));
        return token;
    }

    /**
     * Gasta o token e devolve de quem ele é. Use na mesma transação da ação que ele autoriza: se ela
     * falhar, o token continua valendo.
     *
     * @throws LinkInvalidoException não existe, já foi usado ou venceu
     */
    @Transactional
    public UUID usar(String token, TipoDeToken tipo) {
        String hash = hash(token);
        TokensDeEmailRepository.Guardado guardado =
                repository.achar(tipo, hash).orElseThrow(LinkInvalidoException::desconhecido);
        if (guardado.usadoEm() != null) {
            throw LinkInvalidoException.jaUsado();
        }
        Instant agora = clock.instant();
        if (!agora.isBefore(guardado.venceEm())) {
            throw LinkInvalidoException.vencido();
        }
        if (!repository.marcarComoUsado(guardado.dono(), hash, agora)) {
            throw LinkInvalidoException.jaUsado();
        }
        return guardado.dono();
    }

    /** Os links desta pessoa que ainda valiam passam a contar como usados. */
    @Transactional
    public void invalidarTodos(UUID usuarioId) {
        repository.marcarTodosComoUsados(usuarioId, clock.instant());
    }

    static String hash(String token) {
        try {
            byte[] resumo = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(resumo);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 sempre existe na JVM", e);
        }
    }
}
