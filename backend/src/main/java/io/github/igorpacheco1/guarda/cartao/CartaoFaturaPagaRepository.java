package io.github.igorpacheco1.guarda.cartao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Acesso ao banco para as faturas pagas. Toda consulta filtra pela dona, além do RLS (ADR-0034). */
public interface CartaoFaturaPagaRepository extends JpaRepository<CartaoFaturaPaga, UUID> {

    List<CartaoFaturaPaga> findByUsuarioId(UUID usuarioId);

    Optional<CartaoFaturaPaga> findByUsuarioIdAndCartaoIdAndMesDaFatura(UUID usuarioId, UUID cartaoId,
                                                                         LocalDate mesDaFatura);

    /**
     * Marca a fatura como paga. Se ela já estava, troca o dia e o total: é assim que a pessoa confirma
     * uma fatura que mudou depois de paga. Uma operação só no banco, então dois toques ao mesmo tempo
     * não dão erro. {@code clearAutomatically}: o que o Hibernate tinha na memória ficou velho.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            INSERT INTO cartao_fatura_paga (usuario_id, cartao_id, mes_da_fatura, paga_em, total)
            VALUES (:usuarioId, :cartaoId, :mes, :pagaEm, :total)
            ON CONFLICT (cartao_id, mes_da_fatura) DO UPDATE SET paga_em = EXCLUDED.paga_em, total = EXCLUDED.total
            """, nativeQuery = true)
    void marcar(@Param("usuarioId") UUID usuarioId, @Param("cartaoId") UUID cartaoId, @Param("mes") LocalDate mes,
                @Param("pagaEm") LocalDate pagaEm, @Param("total") BigDecimal total);
}
