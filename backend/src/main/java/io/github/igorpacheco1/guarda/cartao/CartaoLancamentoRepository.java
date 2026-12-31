package io.github.igorpacheco1.guarda.cartao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

/** Acesso ao banco para as parcelas das compras. Toda consulta filtra pela dona, além do RLS (ADR-0034). */
public interface CartaoLancamentoRepository extends JpaRepository<CartaoLancamento, UUID> {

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
}
