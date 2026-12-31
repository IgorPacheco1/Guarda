package io.github.igorpacheco1.guarda.cartao;

import io.github.igorpacheco1.guarda.transacao.Transacao;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.UuidGenerator;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;

/**
 * Entidade JPA da tabela {@code cartao_lancamento} (V15, #402, ADR-0045): de que cartão, compra,
 * parcela e fatura é um lançamento. O valor, a data e a categoria ficam no lançamento.
 */
@Entity
@Table(name = "cartao_lancamento")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CartaoLancamento {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.RANDOM)
    private UUID id;

    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;

    /** O lançamento desta parcela. LAZY: só é lido quando alguém usa. */
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "transacao_id", nullable = false, updatable = false)
    private Transacao transacao;

    @Column(name = "cartao_id", nullable = false)
    private UUID cartaoId;

    /** O mesmo em todas as parcelas da compra. */
    @Column(name = "compra_id", nullable = false, updatable = false)
    private UUID compraId;

    /** De 1 até o total. À vista é 1 de 1. */
    @Column(nullable = false, updatable = false)
    private int parcela;

    @Column(name = "total_parcelas", nullable = false)
    private int totalParcelas;

    /** O mês do vencimento da fatura, sempre no dia 1. */
    @Column(name = "mes_da_fatura", nullable = false)
    private LocalDate mesDaFatura;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    public CartaoLancamento(UUID usuarioId, UUID cartaoId, UUID compraId, Transacao transacao, int parcela,
                            int totalParcelas, YearMonth fatura) {
        this.usuarioId = usuarioId;
        this.compraId = compraId;
        this.transacao = transacao;
        this.parcela = parcela;
        this.criadoEm = Instant.now();
        atualizar(cartaoId, totalParcelas, fatura);
    }

    /** Muda a parcela de cartão ou de fatura, ou o total de parcelas da compra. */
    public void atualizar(UUID cartaoId, int totalParcelas, YearMonth fatura) {
        this.cartaoId = cartaoId;
        this.totalParcelas = totalParcelas;
        this.mesDaFatura = fatura.atDay(1);
    }

    public YearMonth fatura() {
        return YearMonth.from(mesDaFatura);
    }
}
