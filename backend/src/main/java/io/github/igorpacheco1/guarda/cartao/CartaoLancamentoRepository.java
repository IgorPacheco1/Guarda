package io.github.igorpacheco1.guarda.cartao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Acesso ao banco para as parcelas das compras. Toda consulta filtra pela dona, além do RLS (ADR-0034). */
public interface CartaoLancamentoRepository extends JpaRepository<CartaoLancamento, UUID> {

    /** Se o lançamento já é de um cartão. */
    boolean existsByUsuarioIdAndTransacaoId(UUID usuarioId, UUID transacaoId);

    /**
     * As parcelas de uma compra, da primeira para a última, já com o lançamento e a categoria. Vazia se
     * a compra não existe ou é de outra pessoa. Uma parcela excluída sozinha não vem.
     */
    @Query("""
            SELECT l FROM CartaoLancamento l
            JOIN FETCH l.transacao t
            JOIN FETCH t.categoria
            WHERE l.compraId = :compraId AND l.usuarioId = :usuarioId
            ORDER BY l.parcela
            """)
    List<CartaoLancamento> findDaCompra(@Param("compraId") UUID compraId, @Param("usuarioId") UUID usuarioId);

    /** O que está numa fatura, do mais recente para o mais antigo, já com o lançamento e a categoria (#405). */
    @Query("""
            SELECT l FROM CartaoLancamento l
            JOIN FETCH l.transacao t
            JOIN FETCH t.categoria
            WHERE l.usuarioId = :usuarioId AND l.cartaoId = :cartaoId AND l.mesDaFatura = :mes
            ORDER BY t.data DESC, t.criadoEm DESC, t.id
            """)
    List<CartaoLancamento> findDaFatura(@Param("usuarioId") UUID usuarioId, @Param("cartaoId") UUID cartaoId,
                                        @Param("mes") LocalDate mes);

    /**
     * O que está em todas as faturas de {@code de} a {@code ate}, de todos os cartões da pessoa, numa consulta só
     * (#411). Na mesma ordem de {@link #findDaFatura}.
     */
    @Query("""
            SELECT l FROM CartaoLancamento l
            JOIN FETCH l.transacao t
            JOIN FETCH t.categoria
            WHERE l.usuarioId = :usuarioId AND l.mesDaFatura BETWEEN :de AND :ate
            ORDER BY t.data DESC, t.criadoEm DESC, t.id
            """)
    List<CartaoLancamento> findDasFaturas(@Param("usuarioId") UUID usuarioId, @Param("de") LocalDate de,
                                          @Param("ate") LocalDate ate);

    /** O total de uma fatura: as despesas menos os estornos. */
    interface TotalDaFatura {
        UUID getCartaoId();

        /** Como texto ("2027-01"). */
        String getMes();

        BigDecimal getTotal();
    }

    /** O total de cada fatura com compras, de todos os cartões da pessoa, numa consulta só (#405). */
    @Query(value = """
            SELECT l.cartao_id AS "cartaoId", to_char(l.mes_da_fatura, 'YYYY-MM') AS "mes",
                   SUM(CASE WHEN c.tipo = 'DESPESA' THEN t.valor ELSE -t.valor END) AS "total"
            FROM cartao_lancamento l
            JOIN transacao t ON t.id = l.transacao_id
            JOIN categoria c ON c.id = t.categoria_id
            WHERE l.usuario_id = :usuarioId
            GROUP BY l.cartao_id, l.mes_da_fatura
            """, nativeQuery = true)
    List<TotalDaFatura> somarPorFatura(@Param("usuarioId") UUID usuarioId);
}
