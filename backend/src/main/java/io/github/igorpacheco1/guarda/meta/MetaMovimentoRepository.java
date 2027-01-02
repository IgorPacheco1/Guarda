package io.github.igorpacheco1.guarda.meta;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Acesso ao banco para os movimentos das metas. Toda consulta filtra pela dona, além do RLS (ADR-0034).
 *
 * <p>Nas somas, quem guarda entra com o valor, e quem retira, com o valor negativo.
 */
public interface MetaMovimentoRepository extends JpaRepository<MetaMovimento, UUID> {

    Optional<MetaMovimento> findByIdAndUsuarioId(UUID id, UUID usuarioId);

    Optional<MetaMovimento> findByIdAndMetaIdAndUsuarioId(UUID id, UUID metaId, UUID usuarioId);

    /** Do mais recente para o mais antigo; no mesmo dia, o gravado por último primeiro. */
    @Query(value = """
            SELECT * FROM meta_movimento
            WHERE meta_id = :metaId AND usuario_id = :usuarioId
            ORDER BY data DESC, criado_em DESC, id DESC
            """, nativeQuery = true)
    List<MetaMovimento> findDaMeta(@Param("metaId") UUID metaId, @Param("usuarioId") UUID usuarioId);

    /** Quanto há guardado em cada meta da pessoa. Uma meta sem movimento não vem. */
    @Query(value = """
            SELECT meta_id AS id, SUM(CASE WHEN tipo = 'GUARDAR' THEN valor ELSE -valor END) AS total
            FROM meta_movimento
            WHERE usuario_id = :usuarioId
            GROUP BY meta_id
            """, nativeQuery = true)
    List<TotalDaMeta> somarPorMeta(@Param("usuarioId") UUID usuarioId);

    /** Quanto há guardado numa meta. */
    @Query(value = """
            SELECT COALESCE(SUM(CASE WHEN tipo = 'GUARDAR' THEN valor ELSE -valor END), 0.00)
            FROM meta_movimento
            WHERE meta_id = :metaId AND usuario_id = :usuarioId
            """, nativeQuery = true)
    BigDecimal somarDaMeta(@Param("metaId") UUID metaId, @Param("usuarioId") UUID usuarioId);

    /** O que a pessoa guardou menos o que retirou no período, em todas as metas (também nas arquivadas). */
    @Query(value = """
            SELECT COALESCE(SUM(CASE WHEN tipo = 'GUARDAR' THEN valor ELSE -valor END), 0.00)
            FROM meta_movimento
            WHERE usuario_id = :usuarioId AND data BETWEEN :de AND :ate
            """, nativeQuery = true)
    BigDecimal somarDoPeriodo(@Param("usuarioId") UUID usuarioId, @Param("de") LocalDate de,
                              @Param("ate") LocalDate ate);

    /**
     * Grava o movimento, a não ser que o id já exista. Devolve 1 se gravou e 0 se já existia, numa operação
     * só: dois envios iguais ao mesmo tempo não dão erro (como nos lançamentos, #19).
     */
    @Modifying(flushAutomatically = true)
    @Query(value = """
            INSERT INTO meta_movimento (id, usuario_id, meta_id, tipo, valor, data)
            VALUES (:id, :usuarioId, :metaId, :tipo, :valor, :data)
            ON CONFLICT (id) DO NOTHING
            """, nativeQuery = true)
    int inserirSeNaoExistir(@Param("id") UUID id, @Param("usuarioId") UUID usuarioId, @Param("metaId") UUID metaId,
                            @Param("tipo") String tipo, @Param("valor") BigDecimal valor,
                            @Param("data") LocalDate data);
}
