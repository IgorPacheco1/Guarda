package io.github.igorpacheco1.guarda.cartao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Acesso ao banco para os cartões. Toda consulta filtra pela dona, além do RLS (ADR-0034): um
 * cartão de outra pessoa volta vazio, igual a um id que não existe.
 */
public interface CartaoRepository extends JpaRepository<Cartao, UUID> {

    Optional<Cartao> findByIdAndUsuarioId(UUID id, UUID usuarioId);

    boolean existsByUsuarioId(UUID usuarioId);

    /** Os cartões da pessoa: primeiro os em uso, depois os arquivados, em ordem alfabética. */
    @Query("""
            SELECT c FROM Cartao c
            WHERE c.usuarioId = :usuarioId
            ORDER BY c.arquivado, LOWER(c.apelido), c.criadoEm
            """)
    List<Cartao> findDaPessoa(@Param("usuarioId") UUID usuarioId);

    /** Os ids dos cartões da pessoa que têm alguma compra: esses não podem ser excluídos. */
    @Query(value = "SELECT DISTINCT cartao_id FROM cartao_lancamento WHERE usuario_id = :usuarioId",
            nativeQuery = true)
    List<UUID> findIdsComCompras(@Param("usuarioId") UUID usuarioId);

    @Query(value = "SELECT EXISTS (SELECT 1 FROM cartao_lancamento WHERE cartao_id = :id AND usuario_id = :usuarioId)",
            nativeQuery = true)
    boolean temCompras(@Param("id") UUID id, @Param("usuarioId") UUID usuarioId);
}
