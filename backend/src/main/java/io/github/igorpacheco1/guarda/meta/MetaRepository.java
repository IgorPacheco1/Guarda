package io.github.igorpacheco1.guarda.meta;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Acesso ao banco para as metas. Toda consulta filtra pela dona, além do RLS (ADR-0034): a meta de outra
 * pessoa volta vazia, igual a um id que não existe.
 */
public interface MetaRepository extends JpaRepository<Meta, UUID> {

    Optional<Meta> findByIdAndUsuarioId(UUID id, UUID usuarioId);

    boolean existsByUsuarioId(UUID usuarioId);

    /** As metas da pessoa: primeiro as em uso, depois as arquivadas, da mais antiga para a mais nova. */
    @Query("""
            SELECT m FROM Meta m
            WHERE m.usuarioId = :usuarioId
            ORDER BY m.arquivada, m.criadoEm, m.id
            """)
    List<Meta> findDaPessoa(@Param("usuarioId") UUID usuarioId);

    /**
     * Busca a meta e <b>trava a linha dela</b> até o fim da transação ({@code SELECT ... FOR UPDATE}). Quem
     * vai guardar, retirar ou desfazer passa por aqui: dois pedidos ao mesmo tempo viram uma fila, e o
     * segundo já soma com o que o primeiro gravou. Sem a trava, os dois veriam o mesmo total e, juntos,
     * poderiam retirar mais do que existe.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM Meta m WHERE m.id = :id AND m.usuarioId = :usuarioId")
    Optional<Meta> travar(@Param("id") UUID id, @Param("usuarioId") UUID usuarioId);
}
