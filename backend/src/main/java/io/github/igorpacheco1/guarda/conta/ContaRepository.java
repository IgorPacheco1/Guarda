package io.github.igorpacheco1.guarda.conta;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Acesso ao banco para as contas. Toda consulta filtra pela dona, além do RLS (ADR-0034): uma
 * conta de outra pessoa volta vazia, igual a um id que não existe.
 */
public interface ContaRepository extends JpaRepository<Conta, UUID> {

    Optional<Conta> findByIdAndUsuarioId(UUID id, UUID usuarioId);

    /**
     * As contas da pessoa, da que vence primeiro para a última. {@code JOIN FETCH}: a lista sempre
     * mostra a categoria, então ela vem na mesma consulta (sem uma consulta por conta).
     */
    @Query("""
            SELECT c FROM Conta c JOIN FETCH c.categoria
            WHERE c.usuarioId = :usuarioId
            ORDER BY c.primeiroVencimento, c.descricao
            """)
    List<Conta> findDaPessoa(@Param("usuarioId") UUID usuarioId);
}
