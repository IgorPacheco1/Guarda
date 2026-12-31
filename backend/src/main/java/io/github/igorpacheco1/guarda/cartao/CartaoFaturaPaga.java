package io.github.igorpacheco1.guarda.cartao;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;

/**
 * Entidade JPA da tabela {@code cartao_fatura_paga} (V15, #402, ADR-0045): a marca de que uma fatura foi
 * paga. Não cria lançamento: a compra já é o gasto.
 *
 * <p>Só para ler. Quem grava é o {@link CartaoFaturaPagaRepository#marcar}, em SQL, para marcar duas
 * vezes ao mesmo tempo não dar erro.
 */
@Entity
@Table(name = "cartao_fatura_paga")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CartaoFaturaPaga {

    @Id
    private UUID id;

    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    @Column(name = "cartao_id", nullable = false, updatable = false)
    private UUID cartaoId;

    /** O mês do vencimento, sempre no dia 1. */
    @Column(name = "mes_da_fatura", nullable = false, updatable = false)
    private LocalDate mesDaFatura;

    /** O dia em que a pessoa pagou. */
    @Column(name = "paga_em", nullable = false)
    private LocalDate pagaEm;

    /** O total da fatura naquela hora (V16). Se o de agora é outro, a fatura mudou depois de paga. */
    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal total;

    public YearMonth fatura() {
        return YearMonth.from(mesDaFatura);
    }
}
