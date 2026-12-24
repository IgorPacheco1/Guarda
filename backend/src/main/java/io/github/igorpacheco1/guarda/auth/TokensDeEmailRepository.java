package io.github.igorpacheco1.guarda.auth;

import io.github.igorpacheco1.guarda.usuario.UsuarioNoBanco;
import jakarta.persistence.EntityManagerFactory;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Acesso à tabela {@code token_de_email} (V13). Só recebe o hash do token, nunca o token.
 *
 * <p>A tabela tem RLS (ADR-0034), mas quem cria a conta ou abre um link não está logado. Por isso, os
 * métodos que recebem o dono informam a pessoa ao banco antes; vale até o fim da transação, que quem
 * chama precisa ter aberto.
 */
@Repository
@RequiredArgsConstructor
class TokensDeEmailRepository {

    /** Um token guardado. {@code usadoEm} é {@code null} enquanto ele ainda vale. */
    record Guardado(UUID dono, Instant venceEm, Instant usadoEm) {
    }

    private final JdbcTemplate jdbc;
    private final EntityManagerFactory entityManagerFactory;

    /** Guarda o token novo no lugar do anterior do mesmo tipo, que deixa de valer. */
    void guardar(UUID dono, TipoDeToken tipo, String hash, Instant criadoEm, Instant expiraEm) {
        agirComo(dono);
        jdbc.update("""
                        INSERT INTO token_de_email (usuario_id, tipo, token_hash, criado_em, expira_em)
                        VALUES (?, ?, ?, ?, ?)
                        ON CONFLICT (usuario_id, tipo) DO UPDATE
                        SET token_hash = EXCLUDED.token_hash, criado_em = EXCLUDED.criado_em,
                            expira_em = EXCLUDED.expira_em, usado_em = NULL
                        """,
                dono, tipo.name(), hash, Timestamp.from(criadoEm), Timestamp.from(expiraEm));
    }

    /** Acha pelo hash, sem saber de quem é, pela função do banco que existe só para isso. */
    Optional<Guardado> achar(TipoDeToken tipo, String hash) {
        return jdbc.query("SELECT dono, vence_em, foi_usado_em FROM achar_token_de_email(?, ?)",
                (rs, linha) -> {
                    Timestamp usadoEm = rs.getTimestamp("foi_usado_em");
                    return new Guardado(rs.getObject("dono", UUID.class), rs.getTimestamp("vence_em").toInstant(),
                            usadoEm == null ? null : usadoEm.toInstant());
                },
                hash, tipo.name()).stream().findFirst();
    }

    /** Marca como usado. Devolve {@code false} se outra requisição chegou antes. */
    boolean marcarComoUsado(UUID dono, String hash, Instant quando) {
        agirComo(dono);
        return jdbc.update("UPDATE token_de_email SET usado_em = ? WHERE token_hash = ? AND usado_em IS NULL",
                Timestamp.from(quando), hash) == 1;
    }

    void marcarTodosComoUsados(UUID dono, Instant quando) {
        agirComo(dono);
        jdbc.update("UPDATE token_de_email SET usado_em = ? WHERE usuario_id = ? AND usado_em IS NULL",
                Timestamp.from(quando), dono);
    }

    private void agirComo(UUID pessoa) {
        UsuarioNoBanco.informarNaTransacao(entityManagerFactory, Optional.of(pessoa));
    }
}
