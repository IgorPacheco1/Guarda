package io.github.igorpacheco1.guarda.usuario;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Acesso ao banco para usuários. */
public interface UsuarioRepository extends JpaRepository<Usuario, UUID> {

    /** O e-mail precisa já estar normalizado ({@link Usuario#normalizarEmail}). */
    Optional<Usuario> findByEmail(String email);

    /** Apaga as contas que ninguém confirmou e que não mudam desde antes de {@code limite}. */
    @Modifying
    @Query("DELETE FROM Usuario u WHERE u.emailConfirmadoEm IS NULL AND u.atualizadoEm < :limite")
    int apagarNaoConfirmadasAntesDe(@Param("limite") Instant limite);
}
