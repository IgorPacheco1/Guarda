package io.github.igorpacheco1.guarda.conta;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Acesso ao banco para os pagamentos das contas. Toda consulta filtra pela dona, além do RLS. */
public interface ContaPagamentoRepository extends JpaRepository<ContaPagamento, UUID> {

    /** Os pagamentos das contas listadas, para marcar os vencimentos já pagos. */
    List<ContaPagamento> findByUsuarioIdAndContaIdIn(UUID usuarioId, Collection<UUID> contaIds);

    /** O pagamento de um vencimento, para desfazer. */
    Optional<ContaPagamento> findByUsuarioIdAndContaIdAndVencimento(UUID usuarioId, UUID contaId, LocalDate vencimento);

    /** O vencimento mais adiante que já foi pago na conta, ou vazio se nenhum foi (#400). */
    @Query("SELECT MAX(p.vencimento) FROM ContaPagamento p WHERE p.usuarioId = :usuarioId AND p.contaId = :contaId")
    Optional<LocalDate> buscarUltimoVencimentoPago(@Param("usuarioId") UUID usuarioId, @Param("contaId") UUID contaId);

    /** Um pagamento com o valor e a data do lançamento que ele gerou (#302). */
    interface PagamentoComLancamento {
        UUID getContaId();

        LocalDate getVencimento();

        UUID getTransacaoId();

        BigDecimal getValor();

        LocalDate getData();
    }

    /**
     * Os pagamentos das contas listadas, já com o valor e a data de verdade (que ficam no
     * lançamento). Em SQL, porque o pagamento guarda só o id do lançamento. Os apelidos vão entre
     * aspas: sem elas o PostgreSQL os deixa em minúsculas ("contaid"), e não bateriam com a projeção.
     */
    @Query(value = """
            SELECT p.conta_id AS "contaId", p.vencimento AS "vencimento", t.id AS "transacaoId",
                   t.valor AS "valor", t.data AS "data"
            FROM conta_pagamento p
            JOIN transacao t ON t.id = p.transacao_id
            WHERE p.usuario_id = :usuarioId AND p.conta_id IN (:contaIds)
            """, nativeQuery = true)
    List<PagamentoComLancamento> findComLancamento(@Param("usuarioId") UUID usuarioId,
                                                   @Param("contaIds") Collection<UUID> contaIds);
}
